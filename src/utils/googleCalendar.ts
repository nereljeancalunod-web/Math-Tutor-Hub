/**
 * Google Calendar & Google Meet Integration Service
 * 
 * Uses Google Identity Services (GSI) Token Client with the authorized scope:
 * https://www.googleapis.com/auth/calendar.events
 * 
 * Creates genuine Google Calendar events with real Google Meet video conference
 * data via conferenceDataVersion=1 and createRequest.
 */

const GOOGLE_CLIENT_ID = '838504346308-0.apps.googleusercontent.com'; // Injected by platform/OAuth
const CALENDAR_EVENTS_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

export interface GoogleEventResponse {
  eventId: string;
  meetUrl: string;
  htmlLink: string;
  summary: string;
  start: string;
  end: string;
}

let gsiTokenClient: any = null;
let cachedAccessToken: string | null = null;
let tokenExpiresAt: number = 0;

// Load Google Identity Services script
export function loadGsiScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return resolve();
    if ((window as any).google?.accounts?.oauth2) {
      return resolve();
    }
    const existing = document.getElementById('google-gsi-script');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', (err) => reject(err));
      return;
    }
    const script = document.createElement('script');
    script.id = 'google-gsi-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = (err) => reject(new Error('Failed to load Google Identity Services SDK'));
    document.head.appendChild(script);
  });
}

/**
 * Check if we have an active, unexpired Google access token
 */
export function hasGoogleCalendarAuth(): boolean {
  if (cachedAccessToken && Date.now() < tokenExpiresAt - 60000) {
    return true;
  }
  const stored = localStorage.getItem('tutorflow_google_access_token');
  const exp = Number(localStorage.getItem('tutorflow_google_token_exp') || '0');
  if (stored && exp && Date.now() < exp - 60000) {
    cachedAccessToken = stored;
    tokenExpiresAt = exp;
    return true;
  }
  return false;
}

/**
 * Request Google Calendar OAuth Access Token via GSI Token Client popup
 */
export async function authorizeGoogleCalendar(): Promise<string> {
  await loadGsiScript();

  return new Promise((resolve, reject) => {
    if (!(window as any).google?.accounts?.oauth2) {
      return reject(new Error('Google Identity Services SDK is not loaded.'));
    }

    try {
      const client = (window as any).google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: CALENDAR_EVENTS_SCOPE,
        callback: (tokenResponse: any) => {
          if (tokenResponse.error) {
            return reject(new Error(tokenResponse.error_description || tokenResponse.error));
          }
          if (tokenResponse.access_token) {
            cachedAccessToken = tokenResponse.access_token;
            const expiresIn = (tokenResponse.expires_in || 3600) * 1000;
            tokenExpiresAt = Date.now() + expiresIn;
            localStorage.setItem('tutorflow_google_access_token', tokenResponse.access_token);
            localStorage.setItem('tutorflow_google_token_exp', String(tokenExpiresAt));
            resolve(tokenResponse.access_token);
          } else {
            reject(new Error('No access token received from Google.'));
          }
        },
      });

      gsiTokenClient = client;
      // Prompt user to grant permission
      client.requestAccessToken({ prompt: '' });
    } catch (err: any) {
      reject(err);
    }
  });
}

/**
 * Disconnect Google Calendar authentication
 */
export function disconnectGoogleCalendar(): void {
  cachedAccessToken = null;
  tokenExpiresAt = 0;
  localStorage.removeItem('tutorflow_google_access_token');
  localStorage.removeItem('tutorflow_google_token_exp');
}

/**
 * Create a real Google Calendar Event with an authentic Google Meet conference link
 */
export async function createGoogleCalendarMeetEvent(options: {
  summary: string;
  description?: string;
  studentEmail?: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm (24h)
  durationHours: number;
  timeZone?: string;
  calendarId?: string;
}): Promise<GoogleEventResponse> {
  let token = hasGoogleCalendarAuth() ? cachedAccessToken : null;
  if (!token) {
    // Attempt reauthorization prompt
    token = await authorizeGoogleCalendar();
  }

  const {
    summary,
    description = '',
    studentEmail,
    date,
    startTime,
    durationHours,
    timeZone = 'Asia/Manila',
    calendarId = 'primary',
  } = options;

  // Compute ISO start and end timestamps
  const [hours, minutes] = startTime.split(':').map(Number);
  const startDateTime = new Date(`${date}T${startTime}:00`);
  const endDateTime = new Date(startDateTime.getTime() + durationHours * 60 * 60 * 1000);

  const startIso = startDateTime.toISOString();
  const endIso = endDateTime.toISOString();

  // Conference request with unique requestId to ensure genuine Google Meet creation
  const requestId = `meet_req_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

  const eventPayload: any = {
    summary: summary,
    description: description,
    start: {
      dateTime: startIso,
      timeZone: timeZone,
    },
    end: {
      dateTime: endIso,
      timeZone: timeZone,
    },
    conferenceData: {
      createRequest: {
        requestId: requestId,
        conferenceSolutionKey: {
          type: 'hangoutsMeet',
        },
      },
    },
  };

  if (studentEmail && studentEmail.includes('@')) {
    eventPayload.attendees = [{ email: studentEmail.trim() }];
  }

  const calIdEncoded = encodeURIComponent(calendarId);
  // Note: conferenceDataVersion=1 query parameter is strictly REQUIRED for Google to provision the real Meet code
  const url = `https://www.googleapis.com/calendar/v3/calendars/${calIdEncoded}/events?conferenceDataVersion=1`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(eventPayload),
  });

  if (!response.ok) {
    if (response.status === 401) {
      // Token expired, clear cache
      disconnectGoogleCalendar();
      throw new Error('Google authorization expired. Please click "Connect Google Calendar" to re-authorize.');
    }
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Google Calendar API error (${response.status})`);
  }

  const data = await response.json();

  // Extract authentic Google Meet link from conferenceData entryPoints
  let meetUrl = '';
  if (data.conferenceData?.entryPoints) {
    const videoEntry = data.conferenceData.entryPoints.find(
      (ep: any) => ep.entryPointType === 'video' || ep.uri?.includes('meet.google.com')
    );
    if (videoEntry && videoEntry.uri) {
      meetUrl = videoEntry.uri;
    }
  }

  if (!meetUrl && data.hangoutLink) {
    meetUrl = data.hangoutLink;
  }

  return {
    eventId: data.id,
    meetUrl: meetUrl,
    htmlLink: data.htmlLink,
    summary: data.summary,
    start: data.start?.dateTime || startIso,
    end: data.end?.dateTime || endIso,
  };
}

/**
 * Validate whether a given string is a genuine Google Meet URL
 */
export function isValidGoogleMeetUrl(url: string | undefined | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  // Must start with https://meet.google.com/ and have a valid meeting room path
  const meetRegex = /^https:\/\/meet\.google\.com\/[a-z0-9\-]+$/i;
  return meetRegex.test(trimmed);
}
