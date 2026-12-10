"use client";
import { useState, useEffect } from "react";
import { User, Mail, Shield, Camera, Save, ArrowLeft, Loader2, Edit2, Check, UserIcon, Zap } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { api } from "@/lib/api";
import { updateProfile } from "firebase/auth";

interface UserProfile {
  display_name: string;
  bio: string;
  interests: string[];
}

export default function Profile({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<UserProfile>({
    display_name: "",
    bio: "",
    interests: []
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [tempName, setTempName] = useState("");

  useEffect(() => {
    if (user) {
      setTempName(user.displayName || user.email?.split('@')[0] || "");
      fetchProfile();
    }
  }, [user]);

  const fetchProfile = async () => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const data = await api.getProfile(token);
      setProfile({
        display_name: data.display_name || user.displayName || user.email?.split('@')[0] || "",
        bio: data.bio || "",
        interests: data.interests || []
      });
      setTempName(data.display_name || user.displayName || user.email?.split('@')[0] || "");
    } catch (e) {
      console.error("Failed to fetch profile:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    try {
      const token = await user.getIdToken();
      if (tempName !== user.displayName) {
        await updateProfile(user, { displayName: tempName });
      }
      await api.updateProfile({
        display_name: tempName,
        bio: profile.bio,
        interests: profile.interests
      }, token);
      setProfile(prev => ({ ...prev, display_name: tempName }));
      setEditingName(false);
    } catch (e) {
      alert("Error saving profile");
    } finally {
      setSaving(false);
    }
  };

  const toggleInterest = (tag: string) => {
    setProfile(prev => {
      const exists = prev.interests.includes(tag);
      const next = exists ? prev.interests.filter(t => t !== tag) : [...prev.interests, tag];
      return { ...prev, interests: next };
    });
  };

  const INTEREST_TAGS = ["Computer Science", "Mathematics", "Physics", "Machine Learning", "Biology", "Economics", "History", "Law", "Medicine"];

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <Loader2 className="h-10 w-10 text-orange-500 ua-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white py-12 px-6 ua-panel-enter">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-12">
          <button
            onClick={onClose}
            className="flex items-center gap-2 text-slate-500 hover:text-orange-600 transition-colors font-bold group ua-btn"
          >
            <ArrowLeft className="h-5 w-5 group-hover:-translate-x-1 transition-transform" />
            <span>Back to Dashboard</span>
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white px-8 py-3 rounded-2xl font-black shadow-xl shadow-orange-200 transition-all flex items-center gap-2 disabled:opacity-50 ua-btn"
          >
            {saving ? <Loader2 className="h-5 w-5 ua-spin" /> : <Save className="h-5 w-5" />}
            <span>{saving ? "SAVING..." : "SAVE CHANGES"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Left Column: Avatar & Basic Info */}
          <div className="md:col-span-1 space-y-8">
            <div className="bg-white p-8 rounded-[3rem] shadow-xl shadow-orange-100/60 border border-orange-100 flex flex-col items-center text-center ua-card">
              <div className="relative group mb-6">
                <div className="w-32 h-32 rounded-[2.5rem] bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center text-white text-4xl font-black shadow-2xl shadow-orange-200">
                  {tempName.charAt(0).toUpperCase()}
                </div>
                <button className="absolute -bottom-2 -right-2 bg-white p-3 rounded-2xl shadow-xl border border-orange-100 text-orange-600 hover:scale-110 transition-all ua-btn">
                  <Camera className="h-5 w-5" />
                </button>
              </div>

              <div className="w-full">
                {editingName ? (
                  <div className="flex items-center gap-2 mb-2">
                    <input
                      type="text"
                      value={tempName}
                      onChange={(e) => setTempName(e.target.value)}
                      className="w-full text-center font-black text-2xl text-slate-900 bg-orange-50/40 border-2 border-orange-200 rounded-xl py-1 outline-none focus:border-orange-500 transition-colors"
                      autoFocus
                    />
                    <button onClick={() => setEditingName(false)} className="text-orange-600 p-1 hover:bg-orange-50 rounded-lg transition-colors">
                      <Check className="h-5 w-5 ua-check-icon" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-2 mb-1">
                    <h2 className="text-2xl font-black text-slate-900">{tempName}</h2>
                    <button onClick={() => setEditingName(true)} className="text-slate-300 hover:text-orange-600 transition-colors">
                      <Edit2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-6">{user?.email}</p>

                <div className="inline-flex items-center gap-2 bg-orange-50 text-orange-600 px-4 py-1.5 rounded-full text-[11px] font-black uppercase tracking-widest border border-orange-100">
                  <Shield className="h-3.5 w-3.5" /> Verified Student
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-orange-500 to-amber-500 text-white p-8 rounded-[3rem] shadow-2xl shadow-orange-200 relative overflow-hidden ua-card">
              <Zap className="absolute -bottom-6 -right-6 h-32 w-32 text-white/10" />
              <h4 className="text-lg font-black mb-2 tracking-tight">Pro Academic Plan</h4>
              <p className="text-xs text-orange-50 font-medium leading-relaxed mb-6">You have unlimited access to AI study notes, quizzes, and contextual Q&A.</p>
              <div className="text-xs font-black uppercase tracking-widest text-amber-100 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-white animate-pulse"></div> Active Subscription
              </div>
            </div>
          </div>

          {/* Right Column: Bio & Academic Interests */}
          <div className="md:col-span-2 space-y-8">
            <div className="bg-white p-10 rounded-[3rem] shadow-xl shadow-orange-100/60 border border-orange-100 ua-card">
              <h3 className="text-xl font-black text-slate-900 mb-6 flex items-center gap-3">
                <UserIcon className="h-6 w-6 text-orange-500" /> Academic Bio
              </h3>
              <textarea
                value={profile.bio}
                onChange={(e) => setProfile(prev => ({ ...prev, bio: e.target.value }))}
                placeholder="Tell us about your degree, current subjects, or learning goals..."
                rows={4}
                className="w-full p-6 bg-slate-50/70 border border-slate-200 rounded-3xl text-slate-700 font-medium focus:outline-none focus:bg-white focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400 transition-all resize-none"
              />

              <h3 className="text-xl font-black text-slate-900 mt-10 mb-6">Subject Focus</h3>
              <div className="flex flex-wrap gap-3">
                {INTEREST_TAGS.map(tag => {
                  const selected = profile.interests.includes(tag);
                  return (
                    <button
                      key={tag}
                      onClick={() => toggleInterest(tag)}
                      className={`px-5 py-2.5 rounded-2xl text-xs font-black uppercase tracking-widest transition-all ua-btn ${
                        selected
                          ? "bg-orange-500 text-white shadow-lg shadow-orange-200 scale-105"
                          : "bg-orange-50/60 text-slate-600 hover:bg-orange-100/70 hover:text-orange-700 border border-orange-100"
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-white p-10 rounded-[3rem] shadow-xl shadow-orange-100/60 border border-orange-100 flex items-center justify-between ua-card">
              <div className="flex items-center gap-4">
                <div className="p-4 bg-orange-50 text-orange-600 rounded-2xl border border-orange-100">
                  <Mail className="h-6 w-6" />
                </div>
                <div>
                  <h4 className="font-black text-slate-900">Email Notifications</h4>
                  <p className="text-xs text-slate-400 font-medium">Receive weekly study summaries and quiz scores.</p>
                </div>
              </div>
              <div className="w-12 h-6 bg-orange-500 rounded-full relative p-1 cursor-pointer transition-colors">
                <div className="w-4 h-4 bg-white rounded-full translate-x-6 shadow-sm transition-transform"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
