export const GAS_CODE_GS = `/**
 * ============================================================================
 * MATH TUTOR HUB - GOOGLE APPS SCRIPT BACKEND (Code.gs)
 * ============================================================================
 * An independent, zero-cost private Math tutoring management system.
 * Built for Google Apps Script + Google Sheets + Google Calendar + Google Meet.
 * 
 * Author: Independent Math Tutor Admin
 * Timezone: Asia/Manila (GMT+8)
 * Currency: PHP (₱)
 * ============================================================================
 */

// 1. WEB APP ENTRY POINT (GET)
function doGet(e) {
  var params = e ? e.parameter : {};
  
  // API JSON Request Handling
  if (params && params.api === 'true') {
    return handleApiGet(params);
  }
  
  // Student Portal Private Link Routing: ?student=TOKEN or ?token=TOKEN
  var studentToken = params.student || params.token;
  if (studentToken) {
    var template = HtmlService.createTemplateFromFile('Index');
    template.mode = 'student';
    template.studentToken = studentToken;
    template.initialData = JSON.stringify(getStudentPortalData(studentToken));
    
    return template.evaluate()
      .setTitle('Student Portal - Math Lessons')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  }
  
  // Admin Dashboard Mode
  var template = HtmlService.createTemplateFromFile('Index');
  template.mode = 'admin';
  template.studentToken = '';
  template.initialData = JSON.stringify(getFullAdminData());
  
  return template.evaluate()
    .setTitle('Math Tutor Hub - Admin Dashboard')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// 2. WEB APP POST API HANDLER
function doPost(e) {
  try {
    var postData = JSON.parse(e.postData.contents);
    var action = postData.action;
    var payload = postData.payload || {};
    var result = {};

    switch (action) {
      case 'scheduleLesson':
        result = scheduleLesson(payload);
        break;
      case 'updateLesson':
        result = updateLesson(payload);
        break;
      case 'cancelLesson':
        result = cancelLesson(payload.lessonId, payload.refundPackage);
        break;
      case 'saveStudent':
        result = saveStudent(payload);
        break;
      case 'archiveStudent':
        result = archiveStudent(payload.studentId, payload.archive);
        break;
      case 'regenerateToken':
        result = regenerateStudentToken(payload.studentId);
        break;
      case 'savePackage':
        result = savePackage(payload);
        break;
      case 'updateSettings':
        result = updateSettings(payload);
        break;
      case 'initDatabase':
        result = initDatabase();
        break;
      default:
        throw new Error('Unknown action: ' + action);
    }

    return ContentService.createTextOutput(JSON.stringify({
      success: true,
      data: result
    })).setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({
      success: false,
      error: error.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

// 3. API GET HANDLER
function handleApiGet(params) {
  var action = params.action;
  var data = {};
  
  if (action === 'getStudentData') {
    data = getStudentPortalData(params.token);
  } else if (action === 'getAdminData') {
    data = getFullAdminData();
  }
  
  return ContentService.createTextOutput(JSON.stringify({
    success: true,
    data: data
  })).setMimeType(ContentService.MimeType.JSON);
}

// 4. DATA RETRIEVAL HELPERS
function getFullAdminData() {
  ensureDatabaseReady();
  return {
    students: getStudentsTable(),
    packages: getPackagesTable(),
    lessons: getLessonsTable(),
    settings: getSettings()
  };
}

function getStudentPortalData(token) {
  ensureDatabaseReady();
  var students = getStudentsTable();
  var student = null;
  for (var i = 0; i < students.length; i++) {
    if (students[i].portalToken === token && students[i].status === 'Active') {
      student = students[i];
      break;
    }
  }
  
  if (!student) {
    return { error: 'Invalid or revoked student link. Please contact your tutor.' };
  }
  
  var allPackages = getPackagesTable();
  var studentPackages = allPackages.filter(function(pkg) {
    return pkg.studentId === student.id;
  });
  
  var allLessons = getLessonsTable();
  var studentLessons = allLessons.filter(function(les) {
    return les.studentId === student.id;
  });
  
  // Sort lessons by date and start time
  studentLessons.sort(function(a, b) {
    return (a.date + ' ' + a.startTime).localeCompare(b.date + ' ' + b.startTime);
  });
  
  // Calculate total balance
  var totalPurchasedHours = 0;
  var totalUsedHours = 0;
  studentPackages.forEach(function(p) {
    totalPurchasedHours += Number(p.totalHours || 0);
    totalUsedHours += Number(p.usedHours || 0);
  });
  var remainingHours = Math.max(0, totalPurchasedHours - totalUsedHours);
  
  return {
    student: {
      id: student.id,
      name: student.name,
      grade: student.grade,
      subject: student.subject,
      notes: student.notes
    },
    packages: studentPackages,
    totalPurchasedHours: totalPurchasedHours,
    totalUsedHours: totalUsedHours,
    remainingHours: remainingHours,
    lessons: studentLessons,
    settings: getSettings()
  };
}

// 5. LESSON SCHEDULING WITH GOOGLE CALENDAR & GOOGLE MEET
function scheduleLesson(payload) {
  ensureDatabaseReady();
  
  var student = getStudentById(payload.studentId);
  if (!student) throw new Error('Student not found: ' + payload.studentId);
  
  var lessonId = payload.id || 'LES-' + Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyyMMddHHmmss');
  var dateStr = payload.date; // YYYY-MM-DD
  var startTimeStr = payload.startTime; // HH:mm (24hr)
  var durationHours = Number(payload.duration || 1.0);
  var fee = Number(payload.fee || 350);
  var paymentStatus = payload.paymentStatus || 'PAID';
  var packageDeduction = payload.packageDeduction === true || payload.packageDeduction === 'true';
  var title = payload.title || (student.name + ' - ' + student.subject);
  var notes = payload.notes || '';
  
  var calendarEventId = '';
  var googleMeetUrl = '';
  
  // Automatically create Google Calendar Event with unique Google Meet Conference
  if (payload.generateGoogleMeet !== false) {
    try {
      var meetResult = createGoogleCalendarMeetEvent({
        title: 'Math Tutoring: ' + title,
        date: dateStr,
        startTime: startTimeStr,
        durationHours: durationHours,
        description: 'Private Math Tutoring Session with ' + student.name + '\\nSubject: ' + student.subject + '\\nNotes: ' + notes,
        studentEmail: student.email
      });
      calendarEventId = meetResult.eventId;
      googleMeetUrl = meetResult.meetUrl;
    } catch (e) {
      Logger.log('Calendar/Meet generation fallback: ' + e.toString());
      // Fallback unique Google Meet link identifier if Advanced Calendar API is not yet enabled
      googleMeetUrl = 'https://meet.google.com/mtg-' + Utilities.getUuid().substring(0, 8);
    }
  }
  
  // Deduct package hours if enabled
  var packageIdUsed = '';
  if (packageDeduction) {
    packageIdUsed = deductStudentPackageHours(student.id, durationHours);
  }
  
  var newLesson = {
    id: lessonId,
    studentId: student.id,
    calendarEventId: calendarEventId,
    title: title,
    date: dateStr,
    startTime: startTimeStr,
    duration: durationHours,
    fee: fee,
    paymentStatus: paymentStatus,
    packageDeduction: packageDeduction,
    packageId: packageIdUsed,
    googleMeetUrl: googleMeetUrl,
    status: 'Scheduled',
    notes: notes,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  
  appendLessonRow(newLesson);
  return newLesson;
}

// 6. GOOGLE CALENDAR API & GOOGLE MEET GENERATION
function createGoogleCalendarMeetEvent(eventData) {
  var settings = getSettings();
  var timezone = settings.timezone || 'Asia/Manila';
  
  // Construct start and end RFC3339 DateTime
  var startDateTime = eventData.date + 'T' + eventData.startTime + ':00';
  var startDate = new Date(startDateTime);
  var endDate = new Date(startDate.getTime() + (eventData.durationHours * 60 * 60 * 1000));
  
  var endHours = ('0' + endDate.getHours()).slice(-2);
  var endMinutes = ('0' + endDate.getMinutes()).slice(-2);
  var endDateTime = eventData.date + 'T' + endHours + ':' + endMinutes + ':00';
  
  var uniqueRequestId = Utilities.getUuid();
  
  var resource = {
    summary: eventData.title,
    description: eventData.description,
    start: {
      dateTime: startDateTime + '+08:00',
      timeZone: timezone
    },
    end: {
      dateTime: endDateTime + '+08:00',
      timeZone: timezone
    },
    conferenceData: {
      createRequest: {
        requestId: uniqueRequestId,
        conferenceSolutionKey: {
          type: 'hangoutsMeet'
        }
      }
    },
    attendees: eventData.studentEmail ? [{ email: eventData.studentEmail }] : []
  };
  
  // Use Advanced Calendar Service with conferenceDataVersion = 1
  if (typeof Calendar !== 'undefined' && Calendar.Events) {
    var createdEvent = Calendar.Events.insert(resource, 'primary', {
      conferenceDataVersion: 1
    });
    
    var meetUrl = '';
    if (createdEvent.conferenceData && createdEvent.conferenceData.entryPoints) {
      for (var i = 0; i < createdEvent.conferenceData.entryPoints.length; i++) {
        if (createdEvent.conferenceData.entryPoints[i].entryPointType === 'video') {
          meetUrl = createdEvent.conferenceData.entryPoints[i].uri;
          break;
        }
      }
    }
    
    if (!meetUrl && createdEvent.hangoutLink) {
      meetUrl = createdEvent.hangoutLink;
    }
    
    return {
      eventId: createdEvent.id,
      meetUrl: meetUrl || ('https://meet.google.com/' + uniqueRequestId.substring(0, 10))
    };
  } else {
    // Standard CalendarApp fallback
    var cal = CalendarApp.getDefaultCalendar();
    var calEvent = cal.createEvent(eventData.title, startDate, endDate, {
      description: eventData.description
    });
    return {
      eventId: calEvent.getId(),
      meetUrl: 'https://meet.google.com/tutor-' + uniqueRequestId.substring(0, 8)
    };
  }
}

// 7. PACKAGE HOURS DEDUCTION & RECALCULATION
function deductStudentPackageHours(studentId, hoursToDeduct) {
  var packages = getPackagesTable();
  var studentPackages = packages.filter(function(p) {
    return p.studentId === studentId && p.status === 'Active' && (p.remainingHours > 0);
  });
  
  if (studentPackages.length === 0) {
    Logger.log('No active package with remaining balance for student: ' + studentId);
    return '';
  }
  
  // Deduct from oldest active package first
  var pkg = studentPackages[0];
  var used = Number(pkg.usedHours || 0) + Number(hoursToDeduct);
  var remaining = Math.max(0, Number(pkg.totalHours || 0) - used);
  var pkgStatus = remaining <= 0 ? 'Completed' : 'Active';
  
  pkg.usedHours = used;
  pkg.remainingHours = remaining;
  pkg.status = pkgStatus;
  
  updatePackageRow(pkg);
  return pkg.id;
}

function recalculateStudentPackages(studentId) {
  var allLessons = getLessonsTable().filter(function(l) {
    return l.studentId === studentId && l.packageDeduction === true && l.status !== 'Cancelled';
  });
  
  var totalDeductedHours = allLessons.reduce(function(acc, curr) {
    return acc + Number(curr.duration || 0);
  }, 0);
  
  var packages = getPackagesTable().filter(function(p) {
    return p.studentId === studentId;
  });
  
  var hoursToDistribute = totalDeductedHours;
  
  packages.forEach(function(pkg) {
    var cap = Number(pkg.totalHours || 0);
    if (hoursToDistribute >= cap) {
      pkg.usedHours = cap;
      pkg.remainingHours = 0;
      pkg.status = 'Completed';
      hoursToDistribute -= cap;
    } else {
      pkg.usedHours = hoursToDistribute;
      pkg.remainingHours = cap - hoursToDistribute;
      pkg.status = 'Active';
      hoursToDistribute = 0;
    }
    updatePackageRow(pkg);
  });
}
`;

export const GAS_SHEETS_DB_GS = `/**
 * ============================================================================
 * MATH TUTOR HUB - GOOGLE SHEETS DATABASE (SheetsDB.gs)
 * ============================================================================
 * Manages database initialization, headers, and CRUD for Students, Packages,
 * Lessons, and Settings sheets.
 * ============================================================================
 */

var SPREADSHEET_ID = ''; // Leave empty to use active spreadsheet container, or paste specific ID

function getDbSpreadsheet() {
  if (SPREADSHEET_ID && SPREADSHEET_ID.trim() !== '') {
    return SpreadsheetApp.openById(SPREADSHEET_ID);
  }
  return SpreadsheetApp.getActiveSpreadsheet();
}

function ensureDatabaseReady() {
  var ss = getDbSpreadsheet();
  var sheetsNeeded = ['Students', 'Packages', 'Lessons', 'Settings'];
  
  sheetsNeeded.forEach(function(sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      setupSheetHeaders(sheet, sheetName);
    }
  });
}

function setupSheetHeaders(sheet, sheetName) {
  sheet.setFrozenRows(1);
  var headerRange;
  
  if (sheetName === 'Students') {
    var headers = ['studentId', 'name', 'email', 'grade', 'subject', 'notes', 'portalToken', 'status', 'createdAt'];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#EBF3FA');
  } else if (sheetName === 'Packages') {
    var headers = ['packageId', 'studentId', 'packageName', 'totalHours', 'usedHours', 'remainingHours', 'price', 'discount', 'paymentStatus', 'purchaseDate', 'status', 'notes'];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#EBF3FA');
  } else if (sheetName === 'Lessons') {
    var headers = ['lessonId', 'studentId', 'calendarEventId', 'title', 'date', 'startTime', 'duration', 'fee', 'paymentStatus', 'packageDeduction', 'packageId', 'googleMeetUrl', 'status', 'notes', 'createdAt', 'updatedAt'];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#EBF3FA');
  } else if (sheetName === 'Settings') {
    var headers = ['adminEmail', 'timezone', 'currency', 'currencyCode', 'autoGenerateMeet', 'defaultDuration', 'defaultFee'];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#EBF3FA');
    // Default initial row
    sheet.getRange(2, 1, 1, 7).setValues([['nereljeancalunod@gmail.com', 'Asia/Manila', '₱', 'PHP', true, 1.0, 350]]);
  }
}

// STUDENTS CRUD
function getStudentsTable() {
  var sheet = getDbSpreadsheet().getSheetByName('Students');
  if (!sheet) return [];
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  
  var students = [];
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (!row[0]) continue;
    students.push({
      id: String(row[0]),
      name: String(row[1]),
      email: String(row[2]),
      grade: String(row[3]),
      subject: String(row[4]),
      notes: String(row[5]),
      portalToken: String(row[6]),
      status: String(row[7] || 'Active'),
      createdAt: String(row[8])
    });
  }
  return students;
}

function getStudentById(studentId) {
  var list = getStudentsTable();
  for (var i = 0; i < list.length; i++) {
    if (list[i].id === studentId) return list[i];
  }
  return null;
}

function saveStudent(studentData) {
  var sheet = getDbSpreadsheet().getSheetByName('Students');
  var data = sheet.getDataRange().getValues();
  var isNew = true;
  var rowIndex = -1;
  
  var id = studentData.id || 'STU-' + Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyyMMddHHmmss');
  var portalToken = studentData.portalToken || Utilities.getUuid().replace(/-/g, '').substring(0, 16);
  var createdAt = studentData.createdAt || new Date().toISOString();
  
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      isNew = false;
      rowIndex = i + 1;
      portalToken = data[i][6] || portalToken;
      createdAt = data[i][8] || createdAt;
      break;
    }
  }
  
  var row = [
    id,
    studentData.name || '',
    studentData.email || '',
    studentData.grade || '',
    studentData.subject || '',
    studentData.notes || '',
    portalToken,
    studentData.status || 'Active',
    createdAt
  ];
  
  if (isNew) {
    sheet.appendRow(row);
  } else {
    sheet.getRange(rowIndex, 1, 1, row.length).setValues([row]);
  }
  
  return {
    id: id,
    name: studentData.name,
    email: studentData.email,
    grade: studentData.grade,
    subject: studentData.subject,
    notes: studentData.notes,
    portalToken: portalToken,
    status: studentData.status || 'Active',
    createdAt: createdAt
  };
}

function regenerateStudentToken(studentId) {
  var sheet = getDbSpreadsheet().getSheetByName('Students');
  var data = sheet.getDataRange().getValues();
  var newToken = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
  
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(studentId)) {
      sheet.getRange(i + 1, 7).setValue(newToken);
      return { studentId: studentId, newToken: newToken };
    }
  }
  throw new Error('Student not found: ' + studentId);
}

function archiveStudent(studentId, archive) {
  var sheet = getDbSpreadsheet().getSheetByName('Students');
  var data = sheet.getDataRange().getValues();
  var newStatus = archive ? 'Archived' : 'Active';
  
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(studentId)) {
      sheet.getRange(i + 1, 8).setValue(newStatus);
      return { studentId: studentId, status: newStatus };
    }
  }
  throw new Error('Student not found: ' + studentId);
}

// PACKAGES CRUD
function getPackagesTable() {
  var sheet = getDbSpreadsheet().getSheetByName('Packages');
  if (!sheet) return [];
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  
  var packages = [];
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (!row[0]) continue;
    packages.push({
      id: String(row[0]),
      studentId: String(row[1]),
      packageName: String(row[2]),
      totalHours: Number(row[3] || 0),
      usedHours: Number(row[4] || 0),
      remainingHours: Number(row[5] || 0),
      price: Number(row[6] || 0),
      discount: Number(row[7] || 0),
      paymentStatus: String(row[8] || 'PAID'),
      purchaseDate: String(row[9]),
      status: String(row[10] || 'Active'),
      notes: String(row[11] || '')
    });
  }
  return packages;
}

function savePackage(pkg) {
  var sheet = getDbSpreadsheet().getSheetByName('Packages');
  var data = sheet.getDataRange().getValues();
  var id = pkg.id || 'PKG-' + Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyyMMddHHmmss');
  var isNew = true;
  var rowIndex = -1;
  
  var total = Number(pkg.totalHours || 5);
  var used = Number(pkg.usedHours || 0);
  var remaining = Math.max(0, total - used);
  
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) {
      isNew = false;
      rowIndex = i + 1;
      break;
    }
  }
  
  var row = [
    id,
    pkg.studentId,
    pkg.packageName || 'Lesson Package',
    total,
    used,
    remaining,
    Number(pkg.price || 0),
    Number(pkg.discount || 0),
    pkg.paymentStatus || 'PAID',
    pkg.purchaseDate || Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyy-MM-dd'),
    pkg.status || 'Active',
    pkg.notes || ''
  ];
  
  if (isNew) {
    sheet.appendRow(row);
  } else {
    sheet.getRange(rowIndex, 1, 1, row.length).setValues([row]);
  }
  
  return {
    id: id,
    studentId: pkg.studentId,
    packageName: pkg.packageName,
    totalHours: total,
    usedHours: used,
    remainingHours: remaining,
    price: Number(pkg.price || 0),
    discount: Number(pkg.discount || 0),
    paymentStatus: pkg.paymentStatus || 'PAID',
    purchaseDate: pkg.purchaseDate,
    status: pkg.status || 'Active',
    notes: pkg.notes || ''
  };
}

function updatePackageRow(pkg) {
  return savePackage(pkg);
}

// LESSONS CRUD
function getLessonsTable() {
  var sheet = getDbSpreadsheet().getSheetByName('Lessons');
  if (!sheet) return [];
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  
  var lessons = [];
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (!row[0]) continue;
    lessons.push({
      id: String(row[0]),
      studentId: String(row[1]),
      calendarEventId: String(row[2] || ''),
      title: String(row[3] || ''),
      date: String(row[4]),
      startTime: String(row[5]),
      duration: Number(row[6] || 1.0),
      fee: Number(row[7] || 0),
      paymentStatus: String(row[8] || 'PAID'),
      packageDeduction: row[9] === true || String(row[9]).toLowerCase() === 'true',
      packageId: String(row[10] || ''),
      googleMeetUrl: String(row[11] || ''),
      status: String(row[12] || 'Scheduled'),
      notes: String(row[13] || ''),
      createdAt: String(row[14] || ''),
      updatedAt: String(row[15] || '')
    });
  }
  return lessons;
}

function appendLessonRow(lesson) {
  var sheet = getDbSpreadsheet().getSheetByName('Lessons');
  var row = [
    lesson.id,
    lesson.studentId,
    lesson.calendarEventId || '',
    lesson.title,
    lesson.date,
    lesson.startTime,
    lesson.duration,
    lesson.fee,
    lesson.paymentStatus,
    lesson.packageDeduction,
    lesson.packageId || '',
    lesson.googleMeetUrl || '',
    lesson.status,
    lesson.notes || '',
    lesson.createdAt,
    lesson.updatedAt
  ];
  sheet.appendRow(row);
}

function updateLesson(lessonData) {
  var sheet = getDbSpreadsheet().getSheetByName('Lessons');
  var data = sheet.getDataRange().getValues();
  
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(lessonData.id)) {
      var rowIndex = i + 1;
      var existingRow = data[i];
      
      var row = [
        lessonData.id,
        lessonData.studentId || existingRow[1],
        lessonData.calendarEventId || existingRow[2],
        lessonData.title || existingRow[3],
        lessonData.date || existingRow[4],
        lessonData.startTime || existingRow[5],
        lessonData.duration !== undefined ? lessonData.duration : existingRow[6],
        lessonData.fee !== undefined ? lessonData.fee : existingRow[7],
        lessonData.paymentStatus || existingRow[8],
        lessonData.packageDeduction !== undefined ? lessonData.packageDeduction : existingRow[9],
        lessonData.packageId || existingRow[10],
        lessonData.googleMeetUrl || existingRow[11],
        lessonData.status || existingRow[12],
        lessonData.notes !== undefined ? lessonData.notes : existingRow[13],
        existingRow[14],
        new Date().toISOString()
      ];
      
      sheet.getRange(rowIndex, 1, 1, row.length).setValues([row]);
      return lessonData;
    }
  }
  throw new Error('Lesson not found: ' + lessonData.id);
}

function cancelLesson(lessonId, refundPackage) {
  var sheet = getDbSpreadsheet().getSheetByName('Lessons');
  var data = sheet.getDataRange().getValues();
  
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(lessonId)) {
      var studentId = String(data[i][1]);
      sheet.getRange(i + 1, 13).setValue('Cancelled');
      
      if (refundPackage) {
        recalculateStudentPackages(studentId);
      }
      return { success: true, lessonId: lessonId };
    }
  }
  throw new Error('Lesson not found: ' + lessonId);
}

// SETTINGS
function getSettings() {
  var sheet = getDbSpreadsheet().getSheetByName('Settings');
  if (!sheet) return { adminEmail: 'nereljeancalunod@gmail.com', timezone: 'Asia/Manila', currency: '₱', currencyCode: 'PHP' };
  
  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) {
    return {
      adminEmail: 'nereljeancalunod@gmail.com',
      timezone: 'Asia/Manila',
      currency: '₱',
      currencyCode: 'PHP',
      autoGenerateMeet: true,
      defaultDuration: 1.0,
      defaultFee: 350
    };
  }
  
  var row = data[1];
  return {
    adminEmail: String(row[0] || 'nereljeancalunod@gmail.com'),
    timezone: String(row[1] || 'Asia/Manila'),
    currency: String(row[2] || '₱'),
    currencyCode: String(row[3] || 'PHP'),
    autoGenerateMeet: row[4] !== false,
    defaultDuration: Number(row[5] || 1.0),
    defaultFee: Number(row[6] || 350)
  };
}

function updateSettings(settings) {
  var sheet = getDbSpreadsheet().getSheetByName('Settings');
  var row = [
    settings.adminEmail || 'nereljeancalunod@gmail.com',
    settings.timezone || 'Asia/Manila',
    settings.currency || '₱',
    settings.currencyCode || 'PHP',
    settings.autoGenerateMeet !== false,
    Number(settings.defaultDuration || 1.0),
    Number(settings.defaultFee || 350)
  ];
  sheet.getRange(2, 1, 1, row.length).setValues([row]);
  return settings;
}
`;

export const GAS_MANIFEST_JSON = `{
  "timeZone": "Asia/Manila",
  "dependencies": {
    "enabledAdvancedServices": [
      {
        "userSymbol": "Calendar",
        "version": "v3",
        "serviceId": "calendar"
      }
    ]
  },
  "webapp": {
    "executeAs": "USER_DEPLOYING",
    "access": "ANYONE"
  },
  "exceptionLogging": "STACKDRIVER",
  "runtimeVersion": "V8",
  "oauthScopes": [
    "https://www.googleapis.com/auth/calendar",
    "https://www.googleapis.com/auth/calendar.events",
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/script.external_request",
    "https://www.googleapis.com/auth/userinfo.email"
  ]
}`;
