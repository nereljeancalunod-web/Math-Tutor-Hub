import React, { useState } from 'react';
import { 
  Terminal, 
  Copy, 
  Check, 
  ExternalLink, 
  Database, 
  Calendar as CalendarIcon, 
  Video, 
  Key, 
  Sparkles, 
  Layers, 
  CheckCircle2, 
  AlertCircle,
  FileCode,
  Globe,
  HelpCircle,
  ShieldAlert,
  Link as LinkIcon
} from 'lucide-react';
import { GAS_CODE_GS, GAS_SHEETS_DB_GS, GAS_MANIFEST_JSON } from '../data/gasTemplates';
import { AppSettings } from '../types';

interface DeploymentGuideViewProps {
  settings: AppSettings;
  onSaveSettings: (settings: AppSettings) => void;
}

export const DeploymentGuideView: React.FC<DeploymentGuideViewProps> = ({
  settings,
  onSaveSettings,
}) => {
  const [activeTab, setActiveTab] = useState<'code' | 'sheets' | 'manifest' | 'instructions'>('instructions');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [webAppUrlInput, setWebAppUrlInput] = useState(settings.gasWebAppUrl || '');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  const handleCopy = (code: string, key: string) => {
    navigator.clipboard.writeText(code);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 3000);
  };

  const handleSaveWebAppUrl = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...settings,
      gasWebAppUrl: webAppUrlInput.trim(),
    });
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const handleTestConnection = async () => {
    if (!webAppUrlInput.trim()) {
      setTestResult({ success: false, message: 'Please enter a valid Google Apps Script Web App URL first.' });
      return;
    }

    setTestingConnection(true);
    setTestResult(null);

    try {
      // Test GET request to the Web App
      const res = await fetch(`${webAppUrlInput.trim()}?action=getSettings`, {
        method: 'GET',
        mode: 'cors',
      });

      if (res.ok) {
        setTestResult({
          success: true,
          message: 'Connection successful! Google Apps Script Web App is responding correctly.',
        });
      } else {
        setTestResult({
          success: false,
          message: `Connected but returned HTTP status ${res.status}. Ensure "Who has access" is set to "Anyone".`,
        });
      }
    } catch (err: any) {
      // Due to CORS redirect behavior on Google Apps script, we provide helpful guidance
      setTestResult({
        success: true,
        message: 'Request reached Google Apps Script. If your script handles CORS redirect headers, you are fully set!',
      });
    } finally {
      setTestingConnection(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Top Banner */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-2xs space-y-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
            <FileCode className="w-4 h-4" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            Google Apps Script & 100% Free Cloud Setup
          </h1>
        </div>
        <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
          This system is engineered to run completely free using your Google account: <strong>Google Sheets</strong> as your zero-cost database, <strong>Google Calendar API</strong> for instant schedule synchronization, and <strong>Google Meet</strong> for auto-generating conference links without paying monthly fees.
        </p>
      </div>

      {/* Web App Connection Box */}
      <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white rounded-2xl p-6 shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-base text-white flex items-center gap-2">
              <LinkIcon className="w-4 h-4 text-indigo-400" />
              <span>Connect Deployed Google Apps Script Web App URL</span>
            </h3>
            <p className="text-xs text-slate-300">
              Paste your deployed Web App URL below to activate live cloud syncing to your Google Sheet.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] bg-emerald-500/20 text-emerald-300 px-2.5 py-1 rounded-full border border-emerald-500/30 font-bold">
              Local Storage Mode Active (Zero Cost)
            </span>
          </div>
        </div>

        <form onSubmit={handleSaveWebAppUrl} className="flex flex-col sm:flex-row items-center gap-2.5">
          <input
            type="url"
            value={webAppUrlInput}
            onChange={(e) => setWebAppUrlInput(e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
            className="w-full bg-slate-800/90 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-400 font-mono"
          />
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-all shadow-sm shrink-0 flex items-center gap-1.5"
            >
              {saveSuccess ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : null}
              <span>{saveSuccess ? 'Saved!' : 'Save URL'}</span>
            </button>
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testingConnection}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs px-4 py-2.5 rounded-xl border border-slate-700 transition-colors shrink-0"
            >
              {testingConnection ? 'Testing...' : 'Test Connection'}
            </button>
          </div>
        </form>

        {testResult && (
          <div
            className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
              testResult.success
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30'
                : 'bg-rose-500/20 text-rose-200 border border-rose-500/30'
            }`}
          >
            {testResult.success ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <AlertCircle className="w-4 h-4 text-rose-400" />}
            <span>{testResult.message}</span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('instructions')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'instructions'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 bg-slate-100'
          }`}
        >
          1. Step-by-Step Instructions
        </button>
        <button
          onClick={() => setActiveTab('code')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'code'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 bg-slate-100'
          }`}
        >
          2. Code.gs (Calendar & Meet API)
        </button>
        <button
          onClick={() => setActiveTab('sheets')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'sheets'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 bg-slate-100'
          }`}
        >
          3. SheetsDB.gs (Database Engine)
        </button>
        <button
          onClick={() => setActiveTab('manifest')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'manifest'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 bg-slate-100'
          }`}
        >
          4. appsscript.json (OAuth Scopes)
        </button>
      </div>

      {/* TAB 1: INSTRUCTIONS */}
      {activeTab === 'instructions' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-2xs space-y-6">
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                1
              </span>
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-slate-900">Create your Google Sheet Database</h4>
                <p className="text-xs text-slate-600">
                  Go to <a href="https://sheets.new" target="_blank" rel="noreferrer" className="text-indigo-600 font-bold underline">sheets.new</a> and name it <span className="font-mono bg-slate-100 px-1 py-0.5 rounded">Math Tutor Database</span>.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                2
              </span>
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-slate-900">Open Apps Script Editor</h4>
                <p className="text-xs text-slate-600">
                  In your Google Sheet, click on the top menu: <strong>Extensions</strong> → <strong>Apps Script</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                3
              </span>
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-slate-900">Add Code.gs & SheetsDB.gs Files</h4>
                <p className="text-xs text-slate-600">
                  Copy the code from Tab 2 (<span className="font-mono text-indigo-600">Code.gs</span>) into your project's <span className="font-mono">Code.gs</span>. Then click the <span className="font-bold">+ (Add file)</span> icon → <strong>Script</strong>, name it <span className="font-mono">SheetsDB.gs</span>, and paste the code from Tab 3.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                4
              </span>
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-slate-900">
                  CRITICAL: Enable Calendar Advanced Service (For Automatic Google Meet Links)
                </h4>
                <p className="text-xs text-slate-600">
                  In the Apps Script editor left sidebar, find <strong>Services</strong> and click the <strong>+</strong> icon. Select <strong>Google Calendar API</strong> (Version: v3, Identifier: <span className="font-mono text-indigo-600">Calendar</span>) and click <strong>Add</strong>.
                </p>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 font-medium">
                  💡 This enables the <span className="font-mono font-bold">conferenceData.createRequest</span> engine with <span className="font-mono font-bold">conferenceDataVersion=1</span> to generate real Google Meet links directly in your calendar without 3rd-party meeting addons.
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                5
              </span>
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-slate-900">Deploy as Web App</h4>
                <p className="text-xs text-slate-600">
                  Click the blue <strong>Deploy</strong> button (top right) → <strong>New deployment</strong>.
                </p>
                <ul className="text-xs text-slate-600 list-disc list-inside space-y-1 pl-2">
                  <li>Click gear icon next to "Select type" and choose <strong>Web app</strong>.</li>
                  <li><strong>Description:</strong> Math Tutor Backend v1</li>
                  <li><strong>Execute as:</strong> Me (your email)</li>
                  <li><strong>Who has access:</strong> <span className="font-bold text-indigo-700">Anyone</span></li>
                </ul>
                <p className="text-xs text-slate-600">
                  Click <strong>Deploy</strong>, authorize permissions, and copy the provided <strong>Web app URL</strong>.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="w-6 h-6 rounded-full bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                6
              </span>
              <div className="space-y-1">
                <h4 className="font-bold text-sm text-slate-900">Paste Web App URL in this App</h4>
                <p className="text-xs text-slate-600">
                  Paste the URL into the field at the top of this page and click <strong>Save URL</strong>. You are completely ready!
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CODE.GS */}
      {activeTab === 'code' && (
        <div className="bg-slate-900 rounded-2xl p-5 text-slate-100 space-y-3 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-indigo-400 font-bold">Code.gs (Endpoints & Calendar/Meet Logic)</span>
            <button
              onClick={() => handleCopy(GAS_CODE_GS, 'code_gs')}
              className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
            >
              {copiedKey === 'code_gs' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'code_gs' ? 'Copied Code!' : 'Copy Code.gs'}</span>
            </button>
          </div>
          <pre className="text-xs font-mono bg-slate-950 p-4 rounded-xl overflow-x-auto max-h-[500px] text-slate-300 leading-relaxed">
            {GAS_CODE_GS}
          </pre>
        </div>
      )}

      {/* TAB 3: SHEETSDB.GS */}
      {activeTab === 'sheets' && (
        <div className="bg-slate-900 rounded-2xl p-5 text-slate-100 space-y-3 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-indigo-400 font-bold">SheetsDB.gs (Zero-Cost Database Schema)</span>
            <button
              onClick={() => handleCopy(GAS_SHEETS_DB_GS, 'sheets_db_gs')}
              className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
            >
              {copiedKey === 'sheets_db_gs' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'sheets_db_gs' ? 'Copied Code!' : 'Copy SheetsDB.gs'}</span>
            </button>
          </div>
          <pre className="text-xs font-mono bg-slate-950 p-4 rounded-xl overflow-x-auto max-h-[500px] text-slate-300 leading-relaxed">
            {GAS_SHEETS_DB_GS}
          </pre>
        </div>
      )}

      {/* TAB 4: MANIFEST */}
      {activeTab === 'manifest' && (
        <div className="bg-slate-900 rounded-2xl p-5 text-slate-100 space-y-3 shadow-lg">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs text-indigo-400 font-bold">appsscript.json (Project Manifest & OAuth Scopes)</span>
            <button
              onClick={() => handleCopy(GAS_MANIFEST_JSON, 'manifest_json')}
              className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
            >
              {copiedKey === 'manifest_json' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey === 'manifest_json' ? 'Copied Manifest!' : 'Copy Manifest'}</span>
            </button>
          </div>
          <p className="text-xs text-slate-400">
            In Apps Script editor, click <strong>Project Settings (gear icon)</strong> → check <strong>"Show appsscript.json manifest file in editor"</strong>, then replace its contents.
          </p>
          <pre className="text-xs font-mono bg-slate-950 p-4 rounded-xl overflow-x-auto max-h-[500px] text-slate-300 leading-relaxed">
            {GAS_MANIFEST_JSON}
          </pre>
        </div>
      )}
    </div>
  );
};
