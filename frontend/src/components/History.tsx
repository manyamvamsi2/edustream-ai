"use client";
import { useEffect, useState, useMemo } from "react";
import {
  Clock,
  Play,
  Trash2,
  Search,
  Layout,
  Calendar,
  ArrowLeft,
  Video,
  FileText,
  Music,
  Sparkles,
  X,
  ArrowUpDown,
  ExternalLink,
  BookOpen,
  Filter,
  Loader2,
  RefreshCw
} from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/lib/api";

interface HistoryItem {
  _id: string;
  video_id: string;
  title: string;
  url: string;
  thumbnail: string;
  duration?: string;
  created_at: string;
  type?: string;
}

interface HistoryProps {
  onSelectSession: (videoId: string) => void;
  onBack: () => void;
}

export default function History({ onSelectSession, onBack }: HistoryProps) {
  const { user } = useAuth();
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<"all" | "youtube" | "pdf" | "web" | "audio">("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "title">("newest");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchHistory = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const token = await user.getIdToken();
      const res = await api.getHistory(token);
      setHistory(res.history || []);
    } catch (err) {
      console.error("Failed to fetch history", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [user]);

  const handleDelete = async (e: React.MouseEvent, videoId: string) => {
    e.stopPropagation();
    if (!user || deletingId) return;

    setDeletingId(videoId);
    try {
      const token = await user.getIdToken();
      await api.deleteHistoryItem(videoId, token);
      setHistory((prev) => prev.filter((item) => item.video_id !== videoId));
    } catch (err) {
      console.error("Failed to delete history item", err);
    } finally {
      setDeletingId(null);
    }
  };

  const getTypeBadge = (item: HistoryItem) => {
    const type = item.type || (item.url?.includes("youtube.com") || item.url?.includes("youtu.be") ? "youtube" : "web");
    switch (type) {
      case "pdf":
        return { label: "PDF", icon: FileText, color: "text-orange-600", bg: "bg-orange-50" };
      case "web":
        return { label: "Web", icon: ExternalLink, color: "text-amber-700", bg: "bg-amber-50" };
      case "audio":
        return { label: "Audio", icon: Music, color: "text-orange-700", bg: "bg-orange-100" };
      default:
        return { label: "Video", icon: Video, color: "text-rose-600", bg: "bg-rose-50" };
    }
  };

  const filteredHistory = useMemo(() => {
    return history
      .filter((item) => {
        const matchesSearch = item.title?.toLowerCase().includes(searchQuery.toLowerCase());
        if (!matchesSearch) return false;

        if (filterType === "all") return true;
        const type = item.type || (item.url?.includes("youtube.com") || item.url?.includes("youtu.be") ? "youtube" : "web");
        return type === filterType;
      })
      .sort((a, b) => {
        if (sortBy === "newest") {
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        }
        if (sortBy === "oldest") {
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        }
        return (a.title || "").localeCompare(b.title || "");
      });
  }, [history, searchQuery, filterType, sortBy]);

  return (
    <div className="min-h-screen bg-white text-slate-900 pb-20 ua-panel-enter">
      {/* Top Header */}
      <div className="bg-white/95 backdrop-blur-md border-b border-orange-100 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={onBack}
              className="p-2 -ml-2 text-slate-500 hover:text-orange-600 hover:bg-orange-50 rounded-xl transition-colors ua-btn"
              title="Back to Workspace"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2.5">
              <div className="p-2 bg-orange-50 rounded-xl border border-orange-100">
                <Clock className="h-5 w-5 text-orange-600" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-slate-900 tracking-tight leading-none">Study Library</h1>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  {history.length} {history.length === 1 ? "saved session" : "saved sessions"}
                </p>
              </div>
            </div>
          </div>

          <button
            onClick={fetchHistory}
            disabled={loading}
            className="group flex items-center gap-2 px-3 py-1.5 text-xs font-bold text-slate-600 hover:text-orange-600 bg-white hover:bg-orange-50 border border-slate-200 hover:border-orange-200 rounded-xl transition-all ua-btn"
          >
            <RefreshCw className={`h-3.5 w-3.5 ua-refresh-icon ${loading ? "ua-spin text-orange-500" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {/* Search & Filter Toolbar */}
        <div className="bg-white p-3 rounded-2xl border border-orange-100 shadow-sm shadow-orange-50/70 mb-6 flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:w-96">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search study sessions..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-8 py-2 bg-slate-50/70 border border-slate-200 rounded-xl text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-orange-600"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
            <div className="flex items-center bg-orange-50/60 p-1 rounded-xl border border-orange-100">
              {(["all", "youtube", "pdf", "web", "audio"] as const).map((type) => (
                <button
                  key={type}
                  onClick={() => setFilterType(type)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition-all ua-btn ${
                    filterType === type
                      ? "bg-white text-orange-600 shadow-sm border border-orange-100"
                      : "text-slate-500 hover:text-orange-600"
                  }`}
                >
                  {type === "youtube" ? "Video" : type}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
              <ArrowUpDown className="h-3.5 w-3.5 text-orange-500" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-transparent text-xs font-bold text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="title">A-Z</option>
              </select>
            </div>
          </div>
        </div>

        {/* Content Grid */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400">
            <Loader2 className="h-8 w-8 text-orange-500 ua-spin mb-3" />
            <p className="text-sm font-medium">Loading your study library...</p>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="bg-white rounded-3xl border border-dashed border-orange-200 p-12 text-center max-w-md mx-auto mt-10 ua-panel-enter">
            <div className="w-16 h-16 bg-orange-50 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-orange-100">
              <BookOpen className="h-8 w-8 text-orange-500 ua-book-icon" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-1">
              {searchQuery || filterType !== "all" ? "No matching sessions" : "Your library is empty"}
            </h3>
            <p className="text-sm text-slate-500 mb-6">
              {searchQuery || filterType !== "all"
                ? "Try adjusting your search or filters to find what you're looking for."
                : "Process a YouTube lecture, PDF document, or web article to save it here."}
            </p>
            {(searchQuery || filterType !== "all") ? (
              <button
                onClick={() => {
                  setSearchQuery("");
                  setFilterType("all");
                }}
                className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold rounded-xl shadow-md shadow-orange-200 transition-all ua-btn"
              >
                Clear Filters
              </button>
            ) : (
              <button
                onClick={onBack}
                className="px-5 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white text-xs font-bold rounded-xl shadow-lg shadow-orange-200 transition-all ua-btn"
              >
                Start Learning
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredHistory.map((item) => {
              const badge = getTypeBadge(item);
              const TypeIcon = badge.icon;
              const formattedDate = new Date(item.created_at).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
                year: "numeric"
              });

              return (
                <div
                  key={item.video_id}
                  onClick={() => onSelectSession(item.video_id)}
                  className="group bg-white rounded-2xl border border-slate-200/80 hover:border-orange-300 shadow-sm hover:shadow-lg hover:shadow-orange-100/60 transition-all duration-200 overflow-hidden cursor-pointer flex flex-col p-2.5 ua-card"
                >
                  {/* Thumbnail Container */}
                  <div className="relative aspect-video rounded-xl bg-slate-100 overflow-hidden mb-3">
                    {item.thumbnail ? (
                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-800 to-orange-950 flex flex-col items-center justify-center p-4 text-center">
                        <TypeIcon className="h-8 w-8 text-orange-400/90 mb-1" />
                        <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">
                          {badge.label} Document
                        </span>
                      </div>
                    )}

                    {/* Type Badge */}
                    <div className={`absolute top-2 left-2 px-2 py-0.5 rounded-md ${badge.bg} ${badge.color} backdrop-blur-md text-[10px] font-bold flex items-center gap-1 shadow-sm`}>
                      <TypeIcon className="h-3 w-3" />
                      <span>{badge.label}</span>
                    </div>

                    {/* Duration Badge */}
                    {item.duration && (
                      <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold backdrop-blur-sm">
                        {item.duration}
                      </div>
                    )}

                    {/* Quick Delete Button (Top Right on Hover) */}
                    <button
                      onClick={(e) => handleDelete(e, item.video_id)}
                      disabled={deletingId === item.video_id}
                      className="absolute top-2 right-2 p-1.5 bg-black/60 backdrop-blur-md text-white hover:bg-rose-600 hover:text-white rounded-lg transition-all opacity-0 group-hover:opacity-100 active:scale-95 shadow-sm"
                      title="Delete from history"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>

                    {/* Play / Open Hover Overlay */}
                    <div className="absolute inset-0 bg-orange-500/15 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                      <div className="bg-white/95 p-2 rounded-full shadow-lg transform scale-90 group-hover:scale-100 transition-transform text-orange-600">
                        <Play className="h-4 w-4 fill-orange-500" />
                      </div>
                    </div>
                  </div>

                  {/* Card Content & Metadata */}
                  <div className="flex flex-col flex-1 justify-between px-1 pb-1">
                    <h3
                      className="text-xs font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-orange-600 transition-colors h-8 mb-2"
                      title={item.title}
                    >
                      {item.title || "Untitled Session"}
                    </h3>

                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-medium pt-1.5 border-t border-slate-100">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        <span>{formattedDate}</span>
                      </span>

                      <span className="text-orange-600 font-bold group-hover:underline flex items-center gap-0.5">
                        <span>Open</span>
                        <span className="ua-arrow-right inline-block">→</span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
