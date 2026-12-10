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

  // Micro-loader state for smooth page transitions
  const [isSwitching, setIsSwitching] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("edustream_session");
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
    try {
      localStorage.setItem("edustream_session", JSON.stringify({ videoId: id, initialData: data }));
    } catch (e) {}
  };

  const handleReset = () => {
    localStorage.removeItem("edustream_session");
    setIsSwitching(true);
    setTimeout(() => {
      setVideoProcessed(false);
      setVideoId(null);
      setInitialData(null);
      setVideoUrl("");
      setIsSwitching(false);
    }, 350);
  };

  const navigateWithLoader = (setter: (val: boolean) => void) => {
    setIsSwitching(true);
    setTimeout(() => {
      setter(true);
      setIsSwitching(false);
    }, 350);
  };

  const fetchSessionData = async (
    id: string,
    fallbackUrl = "",
    fallbackTitle = "Study Session",
    fallbackContentType = "video"
  ) => {
    const [videoRes, summaryRes, transRes, quizRes] = await Promise.all([
      fetch(api(`/api/video/${id}`)),
      fetch(api(`/api/summary/${id}`)),
      fetch(api(`/api/transcript/${id}`)),
      fetch(api(`/api/quiz/${id}`)),
    ]);

    const videoData = await videoRes.json();
    const summaryData = await summaryRes.json();
    const transData = await transRes.json();
    const quizData = await quizRes.json();

    return {
      url: videoData.url || fallbackUrl,
      title: videoData.title || fallbackTitle,
      summary: summaryData,
      transcript: transData.transcript,
      quiz: quizData.quiz,
      content_type: videoData.content_type || fallbackContentType,
    };
  };

  const readSseStream = async (response: Response): Promise<string | null> => {
    const reader = response.body?.getReader();
    if (!reader) throw new Error("Stream reader unavailable");
    const decoder = new TextDecoder();
    let buffer = "";
    let videoIdResult: string | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.startsWith("data: ")) {
          const jsonStr = line.slice(6).trim();
          if (!jsonStr || jsonStr === "[DONE]") continue;
          let data: any;
          try {
            data = JSON.parse(jsonStr);
          } catch {
            continue;
          }
          if (data.error || data.status === "error") {
            throw new Error(data.error || data.message || "Processing failed");
          }
          if (data.progress !== undefined) setProgressPercent(data.progress);
          if (data.step) setProgressStep(data.step);
          if (data.message) setProgressMessage(data.message);
          if (data.video_id) {
            videoIdResult = data.video_id;
          } else if (data.result?.video_id) {
            videoIdResult = data.result.video_id;
          }
        }
      }
    }
    return videoIdResult;
  };

  const handleProcessUrl = async (url: string) => {
    if (!url) return;
    setLoading(true);
    setProgressPercent(5);
    setProgressStep("Starting");
    setProgressMessage("Initializing media extraction...");
    try {
      const response = await fetch(
        api(`/api/process-video?user_id=${user?.uid || "guest"}`),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
        }
      );
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || "Failed to process URL");
      }
      const id = await readSseStream(response);
      if (!id) throw new Error("Processing completed without a valid video ID");
      const data = await fetchSessionData(id, url, "Video", "video");
      setInitialData(data);
      setVideoId(id);
      saveSession(id, data);
      setVideoProcessed(true);
    } catch (err: any) {
      alert(err.message || "Failed to process URL");
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setProgressPercent(5);
    setProgressStep("Uploading");
    setProgressMessage(`Uploading ${file.name}...`);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch(
        api(`/api/process-file?user_id=${user?.uid || "guest"}`),
        {
          method: "POST",
          body: formData,
        }
      );
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.detail || "Failed to upload file");
      }
      const id = await readSseStream(response);
      if (!id) throw new Error("Processing completed without a valid document ID");
      const data = await fetchSessionData(id, "", file.name || "Document", "document");
      setInitialData(data);
      setVideoId(id);
      saveSession(id, data);
      setVideoProcessed(true);
    } catch (err: any) {
      alert(err.message || "Failed to process file");
    } finally {
      setLoading(false);
    }
  };

  const handleSelectSession = async (selectedId: string) => {
    setShowHistory(false);
    setLoading(true);
    setProgressPercent(25);
    setProgressStep("Loading");
    setProgressMessage("Restoring your study session...");
    try {
      const data = await fetchSessionData(selectedId, "", "Study Session", "video");
      setInitialData(data);
      setVideoId(selectedId);
      saveSession(selectedId, data);
      setVideoProcessed(true);
    } catch (err: any) {
      alert(err.message || "Failed to load session");
    } finally {
      setLoading(false);
    }
  };

  if (authLoading || isSwitching) {
    return <PageLoader />;
  }

  if (showAuth) {
    return (
      <AuthPage
        onAuthSuccess={() => setShowAuth(false)}
        onClose={() => setShowAuth(false)}
      />
    );
  }

  if (showHistory) {
    return (
      <History
        onSelectSession={handleSelectSession}
        onBack={() => setShowHistory(false)}
      />
    );
  }

  if (showProfile) {
    return (
      <Profile
        onBack={() => setShowProfile(false)}
        onOpenHistory={() => {
          setShowProfile(false);
          setShowHistory(true);
        }}
      />
    );
  }

  if (videoProcessed && videoId && initialData) {
    return (
      <Dashboard
        initialVideoId={videoId}
        initialData={initialData}
        userId={user?.uid || "guest"}
        onReset={handleReset}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#faf9f7] text-slate-900 font-sans selection:bg-orange-100 selection:text-orange-900 relative overflow-hidden">
      {/* Subtle Ambient Background Gradients */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-[25%] -right-[15%] w-[60%] h-[60%] rounded-full bg-gradient-to-br from-orange-100/50 via-amber-50/30 to-transparent blur-3xl animate-pulse" style={{ animationDuration: '8s' }} />
        <div className="absolute -bottom-[20%] -left-[10%] w-[50%] h-[50%] rounded-full bg-gradient-to-tr from-orange-50/60 via-rose-50/20 to-transparent blur-3xl animate-pulse" style={{ animationDuration: '10s' }} />
      </div>

      {/* Navigation Header */}
      <nav className="relative z-20 max-w-7xl mx-auto px-6 py-5 flex items-center justify-between border-b border-orange-100/60 bg-white/70 backdrop-blur-md sticky top-0">
        <div className="flex items-center gap-3 group cursor-pointer" onClick={() => window.location.reload()}>
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center shadow-lg shadow-orange-500/20 group-hover:scale-105 transition-transform duration-300">
            <Zap className="w-5 h-5 text-white fill-white" />
          </div>
          <div>
            <span className="text-xl font-bold tracking-tight text-slate-900">
              EduStream <span className="text-orange-500">AI</span>
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <button
                onClick={() => navigateWithLoader(setShowHistory)}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-600 hover:text-orange-600 hover:bg-orange-50 rounded-xl transition-all duration-200 active:scale-95"
              >
                <HistoryIcon className="w-4 h-4" />
                <span className="hidden sm:inline">Library</span>
              </button>
              <button
                onClick={() => navigateWithLoader(setShowProfile)}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:border-orange-300 hover:bg-orange-50/50 rounded-xl shadow-sm transition-all duration-200 active:scale-95"
              >
                <UserIcon className="w-4 h-4 text-orange-500" />
                <span className="hidden sm:inline">{user.displayName || user.email?.split("@")[0] || "Account"}</span>
              </button>
              <button
                onClick={() => signOut(auth)}
                className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all duration-200 active:scale-95"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <button
              onClick={() => navigateWithLoader(setShowAuth)}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 rounded-xl shadow-md shadow-orange-500/20 hover:shadow-lg hover:shadow-orange-500/30 transition-all duration-200 active:scale-95"
            >
              Sign In
            </button>
          )}
        </div>
      </nav>

      {/* Main Content */}
      <main className="relative z-10 max-w-5xl mx-auto px-6 pt-16 pb-24">
        {/* Hero Section */}
        <div className="text-center max-w-3xl mx-auto mb-14 animate-fade-in-up">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-orange-50 border border-orange-200/80 text-orange-700 text-xs font-semibold uppercase tracking-wider mb-6 shadow-sm">
            <span className="w-2 h-2 rounded-full bg-orange-500 animate-ping" />
            <span>Multimodal AI Learning Workspace</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-900 mb-6 leading-[1.12]">
            Turn Any Lecture or Document into{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600">
              Interactive Mastery
            </span>
          </h1>

          <p className="text-lg text-slate-600 leading-relaxed max-w-2xl mx-auto">
            Paste a YouTube link or upload a PDF, audio, or video file. EduStream AI extracts structured summaries, searchable transcripts, adaptive quizzes, and an AI tutor in seconds.
          </p>
        </div>

        {/* Input / Processing Card */}
        <div className="max-w-3xl mx-auto mb-20">
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-xl shadow-orange-900/5 border border-slate-200/80 transition-all duration-300 hover:shadow-2xl hover:shadow-orange-900/10">
            {loading ? (
              <div className="py-10 px-4 text-center space-y-6">
                <div className="relative w-20 h-20 mx-auto">
                  <div className="absolute inset-0 rounded-full border-4 border-orange-100" />
                  <div className="absolute inset-0 rounded-full border-4 border-orange-500 border-t-transparent animate-spin" />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-sm font-bold text-orange-600">{progressPercent}%</span>
                  </div>
                </div>

                <div className="space-y-2 max-w-md mx-auto">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-50 text-orange-700 text-xs font-bold uppercase tracking-wider">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {progressStep || "Processing"}
                  </div>
                  <p className="text-slate-700 font-medium text-base">
                    {progressMessage || "Analyzing your content..."}
                  </p>
                </div>

                <div className="w-full max-w-md mx-auto bg-slate-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-orange-500 to-amber-500 rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${Math.max(5, progressPercent)}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {/* URL Input Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleProcessUrl(videoUrl);
                  }}
                  className="flex flex-col sm:flex-row gap-3"
                >
                  <div className="relative flex-1 group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <LinkIcon className="w-5 h-5 text-slate-400 group-focus-within:text-orange-500 transition-colors" />
                    </div>
                    <input
                      type="url"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="Paste YouTube video or lecture URL..."
                      required
                      className="w-full pl-12 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 focus:bg-white transition-all duration-200"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-7 py-4 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-semibold rounded-2xl shadow-lg shadow-orange-500/25 hover:shadow-xl hover:shadow-orange-500/30 flex items-center justify-center gap-2 transition-all duration-200 active:scale-95 cursor-pointer"
                  >
                    <span>Generate Workspace</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                {/* Divider */}
                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-slate-200" />
                  <span className="flex-shrink mx-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Or upload local media / document
                  </span>
                  <div className="flex-grow border-t border-slate-200" />
                </div>

                {/* File Upload Dropzone */}
                <label className="group flex flex-col items-center justify-center w-full py-8 px-6 border-2 border-dashed border-slate-200 hover:border-orange-400 rounded-2xl bg-slate-50/50 hover:bg-orange-50/30 cursor-pointer transition-all duration-300">
                  <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 group-hover:border-orange-200 group-hover:bg-orange-50 flex items-center justify-center mb-3 shadow-sm group-hover:scale-110 transition-all duration-300">
                    <UploadCloud className="w-6 h-6 text-slate-500 group-hover:text-orange-500 transition-colors" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700 group-hover:text-orange-700 transition-colors">
                    Click to upload Video, Audio, or PDF
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Supports MP4, MP3, WAV, M4A, PDF, DOCX (Max 100MB)
                  </p>
                  <input
                    type="file"
                    accept="video/*,audio/*,.pdf,.docx,.txt"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Features Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-md hover:border-orange-200 transition-all duration-300 group">
            <div className="w-12 h-12 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center mb-5 group-hover:scale-110 transition-transform duration-300">
              <BookOpen className="w-6 h-6 text-orange-500" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">Smart Summaries</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Automatically distills long lectures and dense PDFs into structured executive notes, key concepts, and visual takeaways.
            </p>
          </div>

          <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-md hover:border-orange-200 transition-all duration-300 group">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-100 flex items-center justify-center mb-5 group-hover:scale-110 transition-transform duration-300">
              <CheckCircle className="w-6 h-6 text-amber-500" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">Adaptive Quizzes</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Test your retention instantly with AI-generated multiple choice questions, detailed explanations, and score tracking.
            </p>
          </div>

          <div className="bg-white p-7 rounded-3xl border border-slate-200/80 shadow-sm hover:shadow-md hover:border-orange-200 transition-all duration-300 group">
            <div className="w-12 h-12 rounded-2xl bg-orange-50 border border-orange-100 flex items-center justify-center mb-5 group-hover:scale-110 transition-transform duration-300">
              <MessageSquare className="w-6 h-6 text-orange-600" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">Context-Aware Tutor</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Ask follow-up questions grounded directly in the video transcript or document content with instant timestamped answers.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
