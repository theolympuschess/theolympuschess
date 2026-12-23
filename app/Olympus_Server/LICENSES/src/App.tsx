/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Olympus Universal Stockfish 19 Server Engine - Admin & Testbed Dashboard
 */

import React, { useState, useEffect } from 'react';
import { 
  Activity, Server, Cpu, ShieldCheck, Terminal, BookOpen, 
  Users, Gamepad2, Play, Square, RefreshCw, CheckCircle2, 
  Zap, Database, Globe, Lock, Code, FileText
} from 'lucide-react';
import { OlympusEngineConnection } from './client/OlympusEngineConnection.js';
import { OlympusRemoteStockfishWorker } from './client/OlympusRemoteStockfishWorker.js';

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'console' | 'benchmarks' | 'integration'>('dashboard');
  
  // Server Health & Metrics
  const [healthStatus, setHealthStatus] = useState<any>(null);
  const [metrics, setMetrics] = useState<any>(null);
  const [versionInfo, setVersionInfo] = useState<any>(null);

  // Console State
  const [selectedModule, setSelectedModule] = useState<'study' | 'classroom' | 'game-review'>('study');
  const [accessToken, setAccessToken] = useState('guest-token-olympus-12345');
  const [isConnected, setIsConnected] = useState(false);
  const [fenInput, setFenInput] = useState('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
  const [searchDepth, setSearchDepth] = useState(20);
  const [consoleOutput, setConsoleOutput] = useState<string[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [activeWorker, setActiveWorker] = useState<OlympusRemoteStockfishWorker | null>(null);

  // Benchmarks State
  const [benchRunning, setBenchRunning] = useState(false);
  const [benchResults, setBenchResults] = useState<any>(null);

  useEffect(() => {
    fetchHealth();
    const interval = setInterval(fetchHealth, 5000);
    return () => clearInterval(interval);
  }, []);

  async function fetchHealth() {
    try {
      const hRes = await fetch('/health');
      const hText = await hRes.text();
      if (hText.startsWith('{')) setHealthStatus(JSON.parse(hText));

      const mRes = await fetch('/v1/metrics');
      const mText = await mRes.text();
      if (mText.startsWith('{')) setMetrics(JSON.parse(mText));

      const vRes = await fetch('/v1/version');
      const vText = await vRes.text();
      if (vText.startsWith('{')) setVersionInfo(JSON.parse(vText));
    } catch (e) {
      console.error('Failed to fetch server metrics:', e);
    }
  }

  // Console connection & search handlers
  function startWorkerConnection() {
    if (activeWorker) {
      activeWorker.terminate();
    }

    const connection = new OlympusEngineConnection({
      accessToken
    });

    connection.connect();

    const worker = new OlympusRemoteStockfishWorker({
      connection,
      moduleId: selectedModule,
      options: { multiPV: 5, hashMb: 128, threads: 4 }
    });

    worker.onmessage = (e: any) => {
      setConsoleOutput(prev => [...prev.slice(-100), `< ${e.data}`]);
      if (e.data.includes('bestmove')) {
        setIsSearching(false);
      }
    };

    worker.onerror = (err: any) => {
      setConsoleOutput(prev => [...prev.slice(-100), `[ERROR] ${err.message}`]);
      setIsSearching(false);
    };

    setActiveWorker(worker);
    setIsConnected(true);
    setConsoleOutput(prev => [...prev, `[SYSTEM] Connected to Olympus Remote Engine Server [Module: ${selectedModule}]`]);
  }

  function stopWorkerConnection() {
    if (activeWorker) {
      activeWorker.terminate();
      setActiveWorker(null);
    }
    setIsConnected(false);
    setIsSearching(false);
    setConsoleOutput(prev => [...prev, `[SYSTEM] Disconnected from remote engine session.`]);
  }

  function sendCommand(cmd: string) {
    if (!activeWorker) {
      alert('Please connect to remote engine first.');
      return;
    }
    setConsoleOutput(prev => [...prev, `> ${cmd}`]);
    activeWorker.postMessage(cmd);
    if (cmd.startsWith('go')) {
      setIsSearching(true);
    } else if (cmd === 'stop') {
      setIsSearching(false);
    }
  }

  async function runBenchmark() {
    setBenchRunning(true);
    setBenchResults(null);
    const startTime = performance.now();
    let firstInfoMs: number | null = null;
    let maxDepth = 0;
    let lastNps = 0;
    let bestmove = '';

    const connection = new OlympusEngineConnection({ accessToken });
    const worker = new OlympusRemoteStockfishWorker({
      connection,
      moduleId: 'study',
      options: { multiPV: 1, hashMb: 128 }
    });

    try {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Benchmark timed out after 30s')), 30000);

        worker.onerror = (err: any) => {
          clearTimeout(timeout);
          reject(new Error(err?.message || 'WebSocket connection failed'));
        };

        worker.onmessage = (e: any) => {
          const line = String(e.data || '');
          if (line.startsWith('info ')) {
            if (firstInfoMs === null) {
              firstInfoMs = Math.round(performance.now() - startTime);
            }
            const dMatch = line.match(/\bdepth\s+(\d+)/);
            if (dMatch) maxDepth = Math.max(maxDepth, parseInt(dMatch[1], 10));
            const npsMatch = line.match(/\bnps\s+(\d+)/);
            if (npsMatch) lastNps = parseInt(npsMatch[1], 10);
          } else if (line.startsWith('bestmove ')) {
            bestmove = line;
            clearTimeout(timeout);
            resolve();
          }
        };

        worker.postMessage('position startpos');
        worker.postMessage('go depth 14');
      });

      const duration = Math.round(performance.now() - startTime);
      setBenchResults({
        totalTimeMs: duration,
        avgNps: lastNps > 0 ? `${lastNps.toLocaleString()} nps` : 'N/A',
        timeToFirstInfoMs: firstInfoMs ?? duration,
        depthAchieved: maxDepth,
        bestmove,
        status: 'PASSED'
      });
    } catch (err: any) {
      setBenchResults({
        totalTimeMs: Math.round(performance.now() - startTime),
        avgNps: 'N/A',
        timeToFirstInfoMs: 0,
        depthAchieved: 0,
        error: err?.message || 'Failed',
        status: 'FAILED'
      });
    } finally {
      worker.terminate();
      setBenchRunning(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans antialiased">
      {/* Top Header */}
      <header className="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-indigo-600/20 border border-indigo-500/30 rounded-xl text-indigo-400">
              <Server className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-wide">OLYMPUS STOCKFISH 19</h1>
              <p className="text-xs text-slate-400">Universal Remote Chess Analysis Infrastructure</p>
            </div>
          </div>
          <div className="flex items-center space-x-3">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <span className="w-2 h-2 mr-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              {healthStatus ? 'Server Online' : 'Connecting...'}
            </span>
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
              Stockfish 19 NNUE
            </span>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <div className="border-b border-slate-800 bg-slate-900/30">
        <div className="max-w-7xl mx-auto px-6 flex space-x-8">
          {[
            { id: 'dashboard', label: 'Cluster Dashboard', icon: Activity },
            { id: 'console', label: 'Remote UCI Console', icon: Terminal },
            { id: 'benchmarks', label: 'Engine Benchmarks', icon: Zap },
            { id: 'integration', label: 'Integration SDK & mainUI.html', icon: Code },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center space-x-2 py-4 border-b-2 text-sm font-medium transition-colors ${
                  active
                    ? 'border-indigo-500 text-indigo-400'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-6 py-8">
        {activeTab === 'dashboard' && (
          <div className="space-y-8 animate-fade-in">
            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-sm font-medium">Active Sessions</span>
                  <Activity className="w-5 h-5 text-indigo-400" />
                </div>
                <div className="text-3xl font-extrabold text-white">
                  {metrics?.metrics?.totalSessions || 0}
                </div>
                <div className="text-xs text-slate-500 mt-1">Across all modules</div>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-sm font-medium">Active Users</span>
                  <Users className="w-5 h-5 text-emerald-400" />
                </div>
                <div className="text-3xl font-extrabold text-white">
                  {metrics?.metrics?.activeUsers || 0}
                </div>
                <div className="text-xs text-slate-500 mt-1">Verified Supabase identities</div>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-sm font-medium">Server CPU &amp; Threads</span>
                  <Cpu className="w-5 h-5 text-purple-400" />
                </div>
                <div className="text-xl font-bold text-white">
                  {versionInfo?.cpuCount ? `${versionInfo.cpuCount} vCPU / ${versionInfo.defaultInteractiveThreads} Threads` : 'Stockfish 19 NNUE'}
                </div>
                <div className="text-xs text-slate-500 mt-1">Native x86-64 binary · {versionInfo?.engineMode || 'checking'}</div>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-xl">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-sm font-medium">Server Uptime</span>
                  <Server className="w-5 h-5 text-blue-400" />
                </div>
                <div className="text-2xl font-bold text-white">
                  {metrics?.uptime ? `${Math.round(metrics.uptime)}s` : '0s'}
                </div>
                <div className="text-xs text-slate-500 mt-1">Cloud Run Container Ready</div>
              </div>
            </div>

            {/* Modules Distribution */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {[
                { id: 'study', title: 'Olympus Study Engine', icon: BookOpen, desc: 'MultiPV 1-10, Threat FEN analysis, Auto annotation, Continuous search.' },
                { id: 'classroom', title: 'Olympus Live Classroom', icon: Users, desc: 'Real-time synchronized student/teacher board analysis with independent sessions.' },
                { id: 'game-review', title: 'Olympus Game Review', icon: Gamepad2, desc: 'Parallel multi-worker batch analysis pool with two-pass critical move deepening.' },
              ].map((mod) => {
                const Icon = mod.icon;
                const count = metrics?.metrics?.modules?.[mod.id] || 0;
                return (
                  <div key={mod.id} className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center space-x-3 mb-4">
                        <div className="p-3 bg-indigo-600/10 border border-indigo-500/20 rounded-xl text-indigo-400">
                          <Icon className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-base font-bold text-white">{mod.title}</h3>
                          <span className="text-xs text-indigo-400 font-mono">Module ID: {mod.id}</span>
                        </div>
                      </div>
                      <p className="text-sm text-slate-400 mb-6">{mod.desc}</p>
                    </div>
                    <div className="flex items-center justify-between pt-4 border-t border-slate-800/80 text-sm">
                      <span className="text-slate-400">Active Sessions:</span>
                      <span className="font-bold text-white px-2.5 py-1 bg-slate-800 rounded-lg">{count}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'console' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-fade-in">
            {/* Left Controls */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-6">
              <h2 className="text-lg font-bold text-white flex items-center">
                <Terminal className="w-5 h-5 mr-2 text-indigo-400" />
                Session Controls
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Target Module</label>
                  <select
                    value={selectedModule}
                    onChange={(e) => setSelectedModule(e.target.value as any)}
                    disabled={isConnected}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500"
                  >
                    <option value="study">Study Engine</option>
                    <option value="classroom">Live Classroom Engine</option>
                    <option value="game-review">Game Review Engine</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Supabase Access Token</label>
                  <input
                    type="text"
                    value={accessToken}
                    onChange={(e) => setAccessToken(e.target.value)}
                    disabled={isConnected}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Chess Position (FEN)</label>
                  <input
                    type="text"
                    value={fenInput}
                    onChange={(e) => setFenInput(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm text-white font-mono focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="pt-2">
                  {!isConnected ? (
                    <button
                      onClick={startWorkerConnection}
                      className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl shadow-lg shadow-indigo-600/20 transition-all flex items-center justify-center space-x-2"
                    >
                      <Play className="w-4 h-4" />
                      <span>Create Remote Session</span>
                    </button>
                  ) : (
                    <button
                      onClick={stopWorkerConnection}
                      className="w-full py-3 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-xl shadow-lg shadow-rose-600/20 transition-all flex items-center justify-center space-x-2"
                    >
                      <Square className="w-4 h-4" />
                      <span>Terminate Session</span>
                    </button>
                  )}
                </div>
              </div>

              {isConnected && (
                <div className="pt-4 border-t border-slate-800 space-y-3">
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Quick UCI Commands</span>
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => sendCommand('uci')} className="px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs font-mono text-indigo-300">uci</button>
                    <button onClick={() => sendCommand('isready')} className="px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs font-mono text-indigo-300">isready</button>
                    <button onClick={() => sendCommand(`position fen ${fenInput}`)} className="px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs font-mono text-indigo-300 col-span-2">position fen...</button>
                    <button onClick={() => sendCommand(`go depth ${searchDepth}`)} disabled={isSearching} className="px-3 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-xs font-mono text-white font-semibold">go depth {searchDepth}</button>
                    <button onClick={() => sendCommand('stop')} className="px-3 py-2 bg-rose-600 hover:bg-rose-500 rounded-lg text-xs font-mono text-white font-semibold">stop</button>
                  </div>
                </div>
              )}
            </div>

            {/* Right Terminal Output */}
            <div className="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl p-6 flex flex-col h-[600px]">
              <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-4">
                <div className="flex items-center space-x-2">
                  <span className={`w-3 h-3 rounded-full ${isConnected ? 'bg-emerald-400' : 'bg-slate-600'}`}></span>
                  <span className="text-sm font-semibold text-white">Live UCI Output Stream</span>
                </div>
                <button
                  onClick={() => setConsoleOutput([])}
                  className="text-xs text-slate-400 hover:text-white px-3 py-1 bg-slate-800 rounded-lg"
                >
                  Clear Console
                </button>
              </div>

              <div className="flex-1 bg-slate-950 rounded-xl p-4 font-mono text-xs overflow-y-auto space-y-1.5 border border-slate-900">
                {consoleOutput.length === 0 ? (
                  <div className="text-slate-600 italic">No output yet. Connect and execute UCI commands above.</div>
                ) : (
                  consoleOutput.map((line, idx) => (
                    <div key={idx} className={line.startsWith('>') ? 'text-indigo-300' : line.startsWith('<') ? 'text-emerald-300' : 'text-slate-300'}>
                      {line}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'benchmarks' && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-white mb-2">Stockfish 19 Server Performance Benchmark</h2>
                <p className="text-sm text-slate-400">Benchmark time-to-first-info, depth progression, and node throughput across standard test positions.</p>
              </div>
              <button
                onClick={runBenchmark}
                disabled={benchRunning}
                className="mt-4 md:mt-0 px-6 py-3 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold rounded-xl shadow-lg shadow-indigo-600/20 transition-all flex items-center space-x-2"
              >
                {benchRunning ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Zap className="w-5 h-5" />}
                <span>{benchRunning ? 'Running Benchmarks...' : 'Run Benchmark Suite'}</span>
              </button>
            </div>

            {benchResults && (
              <div className="space-y-4 animate-fade-in">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
                    <div className="text-xs text-slate-400 uppercase font-semibold mb-1">Time to First Info</div>
                    <div className="text-3xl font-extrabold text-emerald-400">{benchResults.timeToFirstInfoMs} ms</div>
                  </div>
                  <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
                    <div className="text-xs text-slate-400 uppercase font-semibold mb-1">Reported NPS</div>
                    <div className="text-2xl font-extrabold text-indigo-400">{benchResults.avgNps}</div>
                  </div>
                  <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
                    <div className="text-xs text-slate-400 uppercase font-semibold mb-1">Max Depth Achieved</div>
                    <div className="text-3xl font-extrabold text-purple-400">{benchResults.depthAchieved}</div>
                  </div>
                  <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
                    <div className="text-xs text-slate-400 uppercase font-semibold mb-1">Status</div>
                    <div className={`text-3xl font-extrabold flex items-center ${benchResults.status === 'PASSED' ? 'text-emerald-400' : 'text-rose-400'}`}>
                      <CheckCircle2 className="w-7 h-7 mr-2" />
                      {benchResults.status}
                    </div>
                  </div>
                </div>
                {benchResults.bestmove && (
                  <div className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-xs font-mono text-slate-300">
                    {benchResults.bestmove} · Total elapsed: {benchResults.totalTimeMs} ms
                  </div>
                )}
                {benchResults.error && (
                  <div className="bg-rose-950/40 border border-rose-500/30 rounded-xl px-4 py-3 text-xs font-mono text-rose-300">
                    {benchResults.error}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'integration' && (
          <div className="space-y-6 animate-fade-in">
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-8 space-y-6">
              <h2 className="text-xl font-bold text-white flex items-center">
                <Code className="w-6 h-6 mr-3 text-indigo-400" />
                Frontend Integration Instructions for <span className="font-mono text-indigo-300 ml-2">mainUI.html</span>
              </h2>

              <div className="bg-amber-950/40 border border-amber-500/30 rounded-xl p-4 text-sm text-amber-200 space-y-2">
                <p className="font-semibold">Use the Published Cloud Run URL (not ais-dev preview URL)</p>
                <p className="text-xs text-amber-100/90 leading-relaxed">
                  External browsers (VS Code Live Server or GitHub Pages) cannot connect to the private <code className="font-mono">ais-dev-...</code> preview URL.
                  After clicking <strong>Publish</strong>, connect your <code className="font-mono">mainUI_engine_modes.html</code> to the public Cloud Run WebSocket endpoint:
                </p>
                <pre className="bg-slate-950 border border-amber-500/20 rounded-lg px-3 py-2 text-xs font-mono text-emerald-300 overflow-x-auto">
{`wss://olympus-universal-stockfish-19-server-engine-925232786818.asia-east1.run.app/ws/v1`}
                </pre>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">
                To replace local browser Web Workers in your existing Olympus Chess Academy application without modifying existing UI handlers or PGN pipelines, simply import <code className="text-indigo-300 font-mono">OlympusRemoteStockfishWorker.js</code> and instantiate it where you previously initialized local Stockfish workers.
              </p>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-white uppercase tracking-wider">1. Study Engine Integration Example</h3>
                <pre className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs font-mono text-emerald-300 overflow-x-auto">
{`import { OlympusRemoteStockfishWorker } from './client/OlympusRemoteStockfishWorker.js';

// Replace: studyEngine = new Worker('./stockfish-19.js');
studyEngine = new OlympusRemoteStockfishWorker({
  moduleId: 'study',
  options: { multiPV: 5, hashMb: 128 }
});

studyEngine.onmessage = function(event) {
  // Existing analysis handlers process event.data seamlessly!
  handleStudyEngineMessage(event.data);
};

studyEngine.postMessage("position fen " + fen);
studyEngine.postMessage("go movetime 30000");`}
                </pre>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-white uppercase tracking-wider">2. Live Classroom Engine Integration Example</h3>
                <pre className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs font-mono text-emerald-300 overflow-x-auto">
{`lpSfWorker = new OlympusRemoteStockfishWorker({
  moduleId: 'classroom',
  options: { multiPV: 5, hashMb: 128 }
});

lpSfWorker.onmessage = function(event) {
  handleLivePuzzleSfMessage(event.data);
};`}
                </pre>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-white uppercase tracking-wider">3. Game Review Parallel Workers Pool Example</h3>
                <pre className="bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs font-mono text-emerald-300 overflow-x-auto">
{`// Create multiple remote workers for parallel Game Review batch analysis
for (let i = 0; i < workerCount; i++) {
  const worker = new OlympusRemoteStockfishWorker({
    moduleId: 'game-review',
    options: { multiPV: 1, hashMb: 64 }
  });
  workers.push(worker);
}`}
                </pre>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
