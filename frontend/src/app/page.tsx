"use client";
import { useState, useEffect } from 'react';
import Dashboard from '@/components/Dashboard';
import AuthPage from '@/components/AuthPage';
import History from '@/components/History';
import Profile from '@/components/Profile';
import { useAuth } from '@/lib/AuthContext';
import { auth } from '@/lib/firebase_config';
import { api } from '@/lib/api';
import { signOut } from 'firebase/auth';
import { Link as LinkIcon, Upload, UploadCloud, Zap, BookOpen, MessageSquare, ArrowRight, History as HistoryIcon, LogOut, User as UserIcon, CheckCircle, Download, Loader2 } from 'lucide-react';
import PageLoader from '@/components/PageLoader';

export default function Home() {
  const { user, loading: authLoading } = useAuth();
  const [videoProcessed, setVideoProcessed] = useState(false);
  const [initialData, setInitialData] = useState<any>(null);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  // Progress states
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressStep, setProgressStep] = useState("");
  const [progressMessage, setProgressMessage] = useState("");
  const [isSwitching, setIsSwitching] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('edustream_session');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.videoId && parsed.initialData) {
          setVideoId(parsed.videoId);
          setInitialData(parsed.initialData);
          setVideoProcessed(true);
        }
      } catch (e) {}
    }
  }, []);

  const saveSession = (id: string, data: any) => {
    localStorage.setItem('edustream_session', JSON.stringify({ videoId: id, initialData: data }));
  };

  const handleReset = () => {
    setIsSwitching(true);
    setTimeout(() => {
      localStorage.removeItem('edustream_session');
      setVideoProcessed(false);
      setInitialData(null);
      setVideoId(null);
      setVideoUrl("");
      setIsSwitching(false);
    }, 600);
  };

  const navigateWithLoader = (setter: (val: boolean) => void) => {
    setIsSwitching(true);
    setTimeout(() => {
      setter(true);
      setIsSwitching(false);
    }, 500);
  };

  const readSseStream = async (response: Response) => {
    if (!response.body) throw new Error("No response stream");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.error) {
              throw new Error(data.error);
            }
            if (data.progress !== undefined) {
              setProgressPercent(data.progress);
              setProgressStep(data.step || "");
              setProgressMessage(data.message || "");
            }
            if (data.step === "done" && data.result) {
              setInitialData(data.result);
              setVideoId(data.result.video_id);
              saveSession(data.result.video_id, data.result);
              setVideoProcessed(true);
              return;
            }
          } catch (e: any) {
            if (e.message && !e.message.includes("JSON")) {
              throw e;
            }
          }
        }
      }
    }
  };

  const handleProcessUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoUrl) return;
    setLoading(true);
    setProgressPercent(5);
    setProgressStep("extract");
    setProgressMessage("Connecting to EduStream AI Engine...");
    try {
      const token = user ? await user.getIdToken() : undefined;
      const response = await api.processUrlStream(videoUrl, token);
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(errText || "Failed to process URL");
      }
      await readSseStream(response);
    } catch (error: any) {
      alert(error.message || "Error processing link. Make sure the URL is valid and accessible.");
    } finally {
      setLoading(false);
    }
  };

  const handleProcessFile = async (file: File) => {
    setLoading(true);
    setProgressPercent(5);
    setProgressStep("extract");
    setProgressMessage(`Uploading ${file.name}...`);
    try {
      const token = user ? await user.getIdToken() : undefined;
      const response = await api.uploadFileStream(file, token);
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(errText || "Failed to process file");
      }
      await readSseStream(response);
    } catch (error: any) {
      alert(error.message || "Error processing file.");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectHistory = async (id: string) => {
    setIsSwitching(true);
    try {
      const token = user ? await user.getIdToken() : undefined;
      const data = await api.getVideoDetails(id, token);
      setInitialData(data);
      setVideoId(id);
      saveSession(id, data);
      setShowHistory(false);
      setVideoProcessed(true);
    } catch (err) {
      alert("Error loading saved session.");
    } finally {
      setIsSwitching(false);
    }
  };

  if (authLoading || isSwitching) {
    return <PageLoader />;
  }

  if (showAuth) {
    return <AuthPage onAuthSuccess={() => setShowAuth(false)} onClose={() => setShowAuth(false)} />;
  }

  if (showHistory) {
    return (
      <History
        onSelectVideo={handleSelectHistory}
        onClose={() => setShowHistory(false)}
      />
    );
  }

  if (showProfile) {
    return <Profile onClose={() => setShowProfile(false)} />;
  }

  if (videoProcessed && initialData && videoId) {
    return (
      <Dashboard
        videoId={videoId}
        initialData={initialData}
        onReset={handleReset}
        onOpenHistory={() => navigateWithLoader(setShowHistory)}
        onOpenProfile={() => navigateWithLoader(setShowProfile)}
        onOpenAuth={() => navigateWithLoader(setShowAuth)}
      />
    );
  }

  const steps = [
    { id: "extract", name: "Extract Content", icon: <Download className="h-5 w-5" /> },
    { id: "transcribe", name: "Transcribe / Parse", icon: <MessageSquare className="h-5 w-5" /> },
    { id: "generate", name: "Generate Notes & Quiz", icon: <Zap className="h-5 w-5" /> }
  ];

  const getStepIndex = (s: string) => {
    if (s === "extract") return 0;
    if (s === "transcribe") return 1;
    if (s === "generate") return 2;
    if (s === "done") return 3;
    return 0;
  };
  const currentStepIdx = getStepIndex(progressStep);

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans selection:bg-orange-100 selection:text-orange-700 ua-panel-enter">
      {/* Navbar */}
      <nav className="border-b border-orange-100 bg-white/90 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => window.location.reload()}>
            <div className="bg-orange-50 p-1.5 rounded-xl border border-orange-100">
              <img src="/logo.png" alt="EduStream AI" className="h-9 w-9 object-contain" />
            </div>
            <span className="text-xl font-black tracking-tight text-slate-900">EduStream AI</span>
          </div>

          <div className="hidden md:flex items-center gap-8 text-sm font-bold text-slate-500">
            <a href="#features" className="hover:text-orange-600 transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-orange-600 transition-colors">How it works</a>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => navigateWithLoader(setShowHistory)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-slate-600 hover:bg-orange-50 hover:text-orange-600 transition-all ua-btn"
                >
                  <HistoryIcon className="h-4 w-4 text-orange-500" /> History
                </button>
                <button
                  onClick={() => navigateWithLoader(setShowProfile)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-slate-600 hover:bg-orange-50 hover:text-orange-600 transition-all ua-btn"
                >
                  <UserIcon className="h-4 w-4 text-orange-500" /> {user.displayName || user.email?.split('@')[0]}
                </button>
                <button
                  onClick={() => signOut(auth)}
                  className="p-2 text-slate-400 hover:text-red-500 transition-colors ua-btn"
                  title="Sign Out"
                >
                  <LogOut className="h-5 w-5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => navigateWithLoader(setShowAuth)}
                className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white px-6 py-2.5 rounded-2xl text-sm font-bold transition-all shadow-lg shadow-orange-200 ua-btn"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <main className="max-w-5xl mx-auto px-6 pt-20 pb-24 text-center">
        <div className="inline-flex items-center gap-2 bg-orange-50 border border-orange-100 px-4 py-2 rounded-full text-xs font-extrabold text-orange-600 uppercase tracking-widest mb-8">
          <Zap className="h-3.5 w-3.5 fill-orange-500 text-orange-500" /> AI-Powered Study Companion
        </div>

        <h1 className="text-5xl md:text-7xl font-black text-slate-900 tracking-tight leading-[1.08] mb-8">
          Turn Any Video or Document Into <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-amber-500">Exam-Ready Study Notes</span>
        </h1>

        <p className="text-xl text-slate-500 max-w-2xl mx-auto leading-relaxed mb-12 font-medium">
          Paste a YouTube lecture, educational website URL, or upload your PDFs and slides. Get clean structured notes, interactive quizzes, and 24/7 AI tutoring in seconds.
        </p>

        {/* Action Box */}
        <div className="max-w-3xl mx-auto bg-white p-4 rounded-[3rem] shadow-2xl shadow-orange-100/80 border border-orange-100 mb-20 relative">
          <form onSubmit={handleProcessUrl} className="flex flex-col md:flex-row gap-3">
            <div className="flex-1 flex items-center bg-slate-50/70 border border-slate-200 rounded-[2rem] px-6 py-4 focus-within:bg-white focus-within:border-orange-400 focus-within:ring-4 focus-within:ring-orange-500/15 transition-all">
              <LinkIcon className="h-5 w-5 text-slate-400 mr-4 shrink-0" />
              <input
                type="url"
                placeholder="Paste YouTube URL, Coursera link, or educational webpage..."
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                disabled={loading}
                className="w-full bg-transparent text-slate-800 font-semibold placeholder:text-slate-400 focus:outline-none disabled:opacity-50"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !videoUrl}
              className="group bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white px-10 py-5 rounded-[2rem] font-black text-base transition-all shadow-xl shadow-orange-200 flex items-center justify-center gap-3 disabled:opacity-50 ua-btn"
            >
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 ua-spin" />
                  Processing...
                </>
              ) : (
                <>
                  Process <ArrowRight className="h-5 w-5 ua-arrow-right" />
                </>
              )}
            </button>
          </form>

          {/* Animated Progress Indicator */}
          {loading && (
            <div className="mt-8 px-6 pb-4 text-left ua-panel-enter">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-black uppercase tracking-widest text-orange-600 animate-pulse">
                  {progressMessage || "Starting engine..."}
                </span>
                <span className="text-sm font-black text-slate-900">{progressPercent}%</span>
              </div>
              <div className="w-full bg-orange-50 h-3 rounded-full overflow-hidden mb-8 border border-orange-100">
                <div
                  className="bg-gradient-to-r from-orange-500 to-amber-500 h-full transition-all duration-700 ease-out rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <div className="grid grid-cols-3 gap-4 relative">
                {steps.map((step, idx) => {
                  const isCompleted = currentStepIdx > idx;
                  const isActive = currentStepIdx === idx;
                  return (
                    <div key={step.id} className="flex flex-col items-center relative z-10">
                      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-500 ${
                        isCompleted ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-100' :
                        isActive ? 'bg-orange-500 text-white shadow-xl shadow-orange-200 scale-110' :
                        'bg-slate-50 text-slate-300 border border-slate-100'
                      }`}>
                        {isCompleted ? <CheckCircle className="h-6 w-6 ua-check-icon" /> : step.icon}
                      </div>
                      <span className={`text-[10px] font-black uppercase tracking-widest mt-4 text-center ${isActive || isCompleted ? 'text-slate-900' : 'text-slate-300'}`}>
                        {step.name.split(' ')[0]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {!loading && (
            <div className="mt-10">
              <div
                onClick={() => document.getElementById('file-upload')?.click()}
                className="border-2 border-dashed border-orange-200/80 rounded-[2.5rem] p-12 hover:border-orange-400 hover:bg-orange-50/40 transition-all cursor-pointer group"
              >
                <input
                  id="file-upload"
                  type="file"
                  accept=".pdf,.docx,.doc,.pptx,.ppt,video/*,.mp3,.wav"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleProcessFile(file);
                  }}
                />
                <div className="bg-white w-16 h-16 rounded-3xl flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform shadow-sm group-hover:shadow-md border border-orange-100">
                  <UploadCloud className="h-8 w-8 text-slate-400 group-hover:text-orange-500 ua-upload-icon transition-colors" />
                </div>
                <p className="font-black text-xl text-slate-800">Drop your study material or video here</p>
                <p className="text-slate-400 font-medium mt-2">PDF, Word (DOCX), PowerPoint (PPTX), Video, or Audio</p>
              </div>
            </div>
          )}
        </div>

        {/* How it works */}
        <div id="how-it-works" className="mb-32">
          <h2 className="text-3xl font-black text-slate-900 mb-12">How it works</h2>
          <div className="grid md:grid-cols-3 gap-12 text-left">
            <div className="relative">
              <div className="bg-orange-50 border border-orange-100 w-12 h-12 rounded-2xl flex items-center justify-center font-black text-orange-600 mb-6">1</div>
              <h4 className="text-xl font-bold text-slate-900 mb-2">Paste Video Link</h4>
              <p className="text-slate-500 font-medium">Simply drop a YouTube URL or upload your local lecture files to the workspace.</p>
              <div className="hidden md:block absolute top-6 left-20 w-full h-px border-t-2 border-dashed border-orange-100"></div>
            </div>
            <div className="relative">
              <div className="bg-orange-50 border border-orange-100 w-12 h-12 rounded-2xl flex items-center justify-center font-black text-orange-600 mb-6">2</div>
              <h4 className="text-xl font-bold text-slate-900 mb-2">AI Extraction</h4>
              <p className="text-slate-500 font-medium">Our engine transcribes the audio and extracts core academic definitions and equations.</p>
              <div className="hidden md:block absolute top-6 left-20 w-full h-px border-t-2 border-dashed border-orange-100"></div>
            </div>
            <div>
              <div className="bg-orange-50 border border-orange-100 w-12 h-12 rounded-2xl flex items-center justify-center font-black text-orange-600 mb-6">3</div>
              <h4 className="text-xl font-bold text-slate-900 mb-2">Master Topic</h4>
              <p className="text-slate-500 font-medium">Review your formatted notes, take adaptive quizzes, and ask the AI tutor anything.</p>
            </div>
          </div>
        </div>

        {/* Feature Grid */}
        <div id="features" className="grid md:grid-cols-3 gap-8 text-left">
          <div className="group bg-white p-10 rounded-[2.5rem] border border-orange-100/80 shadow-sm hover:shadow-xl hover:shadow-orange-100/60 transition-all ua-card">
            <div className="bg-orange-50 w-14 h-14 rounded-2xl flex items-center justify-center mb-8 border border-orange-100">
              <Zap className="h-7 w-7 text-orange-500 fill-orange-500" />
            </div>
            <h3 className="text-2xl font-black text-slate-900 mb-4">Instant Transcription</h3>
            <p className="text-slate-500 leading-relaxed font-medium">Automatically extract clean, timestamped transcripts from hours of lecture video with 99% accuracy.</p>
          </div>

          <div className="group bg-white p-10 rounded-[2.5rem] border border-orange-100/80 shadow-sm hover:shadow-xl hover:shadow-orange-100/60 transition-all ua-card">
            <div className="bg-amber-50 w-14 h-14 rounded-2xl flex items-center justify-center mb-8 border border-amber-100">
              <BookOpen className="h-7 w-7 text-amber-500 ua-book-icon" />
            </div>
            <h3 className="text-2xl font-black text-slate-900 mb-4">Structured Notes</h3>
            <p className="text-slate-500 leading-relaxed font-medium">Get university-grade notes organized by key concepts, mathematical formulas, and exam summaries.</p>
          </div>

          <div className="group bg-white p-10 rounded-[2.5rem] border border-orange-100/80 shadow-sm hover:shadow-xl hover:shadow-orange-100/60 transition-all ua-card">
            <div className="bg-orange-50 w-14 h-14 rounded-2xl flex items-center justify-center mb-8 border border-orange-100">
              <MessageSquare className="h-7 w-7 text-orange-600 fill-orange-500" />
            </div>
            <h3 className="text-2xl font-black text-slate-900 mb-4">Contextual Tutor</h3>
            <p className="text-slate-500 leading-relaxed font-medium">Ask anything about the video or document. Our AI answers strictly based on your source material.</p>
          </div>
        </div>
      </main>
    </div>
  );
}
