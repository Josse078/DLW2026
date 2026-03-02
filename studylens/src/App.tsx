/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, LineChart, Line, Legend
} from 'recharts';
import { 
  LayoutDashboard, 
  MessageSquare, 
  Settings, 
  Upload, 
  Play, 
  TrendingUp, 
  TrendingDown, 
  Minus, 
  AlertCircle, 
  BrainCircuit, 
  ChevronRight,
  Send,
  Loader2,
  X,
  Menu,
  Bell,
  Clock
} from 'lucide-react';
import { GoogleGenAI, Type } from "@google/genai";
import Markdown from 'react-markdown';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// --- Utils ---
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---
interface QuizAttempt {
  question: string;
  topic: string;
  score: number;
  date: string;
  timeSpent: number; // in seconds
}

interface AnalysisResults {
  momentumScore: number;
  momentumLabel: 'Improving' | 'Stagnating' | 'Regressing';
  mistakePattern: {
    type: 'Careless' | 'Knowledge Gap';
    explanation: string;
  };
  focusQueue: string[];
  topicScores: { topic: string; averageScore: number }[];
  gapAlerts: { topic: string; daysSince: number }[];
  progressionData: { date: string; score: number }[];
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

// --- Constants ---
const MODEL_NAME = "gemini-3-flash-preview";

// --- Mock Data Generator ---
const generateDemoData = (): QuizAttempt[] => {
  const topics = ['Calculus', 'Algebra', 'Physics', 'Statistics'];
  const data: QuizAttempt[] = [];
  const now = new Date();
  
  // Alex's profile: Strong in Physics, Weak in Calculus
  for (let i = 0; i < 30; i++) {
    const topic = topics[Math.floor(Math.random() * topics.length)];
    const date = new Date(now);
    date.setDate(now.getDate() - (30 - i) * 3); // Spanning ~3 months
    
    let baseScore = 70;
    if (topic === 'Physics') baseScore = 85;
    if (topic === 'Calculus') baseScore = 55;
    
    // Add some "momentum" - scores slightly improve over time
    const improvement = (i / 30) * 15;
    const randomVar = Math.random() * 20 - 10;
    const score = Math.min(100, Math.max(0, Math.round(baseScore + improvement + randomVar)));
    
    data.push({
      question: `Question ${i + 1} on ${topic}`,
      topic,
      score,
      date: date.toISOString().split('T')[0],
      timeSpent: Math.floor(Math.random() * 120) + 30, // 30-150 seconds
    });
  }
  return data;
};

// --- Main App ---
export default function App() {
  const [apiKey, setApiKey] = useState<string>(import.meta.env.VITE_GEMINI_API_KEY || '');
  const [studentData, setStudentData] = useState<QuizAttempt[] | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResults | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [rawInput, setRawInput] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // If API key is provided via environment, we can close settings if it was open
    if (import.meta.env.VITE_GEMINI_API_KEY && !apiKey) {
      setApiKey(import.meta.env.VITE_GEMINI_API_KEY);
    }
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      parseAndSetData(text);
    };
    reader.readAsText(file);
  };

  const parseAndSetData = (text: string) => {
    try {
      const lines = text.trim().split('\n');
      const headers = lines[0].toLowerCase().split(',');
      
      const parsed: QuizAttempt[] = lines.slice(1).map(line => {
        const values = line.split(',');
        const obj: any = {};
        headers.forEach((header, i) => {
          const val = values[i]?.trim();
          if (header.includes('score') || header.includes('spent') || header.includes('time')) {
            obj[header] = Number(val);
          } else {
            obj[header] = val;
          }
        });
        return {
          question: obj.question || 'Unknown',
          topic: obj.topic || 'General',
          score: obj.score ?? 0,
          date: obj.date || new Date().toISOString().split('T')[0],
          timeSpent: obj.time_spent || obj.timespent || 0
        };
      });
      
      setStudentData(parsed);
      runAnalysis(parsed);
    } catch (err) {
      alert("Error parsing data. Please ensure it's a valid CSV with headers: question, topic, score, date, time_spent");
    }
  };

  const runAnalysis = async (data: QuizAttempt[]) => {
    if (!apiKey) {
      setIsSettingsOpen(true);
      return;
    }

    setIsLoading(true);
    try {
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Analyze this student quiz data and return a JSON object.
        Data: ${JSON.stringify(data.slice(-50))} // Limit to last 50 for context
        Current Date: ${new Date().toISOString().split('T')[0]}
        
        Required JSON format:
        {
          "momentumScore": number (0-100),
          "momentumLabel": "Improving" | "Stagnating" | "Regressing",
          "mistakePattern": {
            "type": "Careless" | "Knowledge Gap",
            "explanation": "Short sentence explaining why"
          },
          "focusQueue": ["Topic 1", "Topic 2", "Topic 3"], // MUST be strictly ordered by lowest averageScore first
          "topicScores": [{"topic": "string", "averageScore": number}],
          "gapAlerts": [{"topic": "string", "daysSince": number}], // Topics not studied in > 10 days
          "progressionData": [{"date": "YYYY-MM-DD", "score": number}] // 10-15 data points showing average score over time
        }`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              momentumScore: { type: Type.NUMBER },
              momentumLabel: { type: Type.STRING },
              mistakePattern: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  explanation: { type: Type.STRING }
                },
                required: ["type", "explanation"]
              },
              focusQueue: { type: Type.ARRAY, items: { type: Type.STRING } },
              topicScores: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    topic: { type: Type.STRING },
                    averageScore: { type: Type.NUMBER }
                  },
                  required: ["topic", "averageScore"]
                }
              },
              gapAlerts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    topic: { type: Type.STRING },
                    daysSince: { type: Type.NUMBER }
                  },
                  required: ["topic", "daysSince"]
                }
              },
              progressionData: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    date: { type: Type.STRING },
                    score: { type: Type.NUMBER }
                  },
                  required: ["date", "score"]
                }
              }
            },
            required: ["momentumScore", "momentumLabel", "mistakePattern", "focusQueue", "topicScores", "gapAlerts", "progressionData"]
          }
        }
      });

      const result = JSON.parse(response.text || '{}') as AnalysisResults;
      setAnalysis(result);
      
      // Initial AI Tutor Insight
      const insightResponse = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: `Based on this analysis: ${JSON.stringify(result)}, provide a friendly, personalized 2-sentence summary for the student Alex. Start with "Hi Alex! Based on your data..."`,
      });
      
      setChatMessages([{ role: 'model', text: insightResponse.text || 'Hello! I am ready to help you study.' }]);
    } catch (err) {
      console.error(err);
      alert("Analysis failed. Check your API key and try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || !apiKey || isChatLoading) return;

    const newMessages: ChatMessage[] = [...chatMessages, { role: 'user', text }];
    setChatMessages(newMessages);
    setIsChatLoading(true);

    try {
      const ai = new GoogleGenAI({ apiKey });
      const chat = ai.chats.create({
        model: MODEL_NAME,
        config: {
          systemInstruction: `You are StudyLens AI, a personal tutor. 
          Context: The student is Alex. 
          Current Analysis: ${JSON.stringify(analysis)}. 
          Data: ${JSON.stringify(studentData?.slice(-20))}.
          Be encouraging, concise, and data-driven.`,
        }
      });

      const response = await chat.sendMessage({ message: text });
      setChatMessages([...newMessages, { role: 'model', text: response.text || "I'm sorry, I couldn't process that." }]);
    } catch (err) {
      console.error(err);
      setChatMessages([...newMessages, { role: 'model', text: "Error connecting to AI. Please check your settings." }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const loadDemo = () => {
    const data = generateDemoData();
    setStudentData(data);
    if (apiKey) {
      runAnalysis(data);
    } else {
      setIsSettingsOpen(true);
    }
  };

  // --- UI Components ---

  const Landing = () => (
    <div className="flex flex-col items-center justify-center min-h-[80vh] px-4 text-center">
      <div className="mb-8 p-4 bg-emerald-500/10 rounded-full">
        <BrainCircuit className="w-16 h-16 text-emerald-400" />
      </div>
      <h1 className="text-5xl font-bold mb-4 tracking-tight text-white">StudyLens</h1>
      <p className="text-zinc-400 max-w-lg mb-12 text-lg">
        Upload your quiz data to uncover hidden learning patterns and get personalized AI tutoring.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-2xl">
        <div className="p-8 bg-zinc-900 border border-zinc-800 rounded-3xl hover:border-emerald-500/50 transition-all group">
          <Upload className="w-10 h-10 text-emerald-400 mb-4 group-hover:scale-110 transition-transform" />
          <h3 className="text-xl font-semibold mb-2 text-white">Upload CSV</h3>
          <p className="text-zinc-500 text-sm mb-6">Import question, topic, score, date, time_spent</p>
          <label className="cursor-pointer bg-white text-black px-6 py-2.5 rounded-full font-medium hover:bg-zinc-200 transition-colors inline-block">
            Choose File
            <input type="file" accept=".csv" className="hidden" onChange={handleFileUpload} />
          </label>
        </div>

        <div className="p-8 bg-zinc-900 border border-zinc-800 rounded-3xl hover:border-emerald-500/50 transition-all group">
          <Play className="w-10 h-10 text-emerald-400 mb-4 group-hover:scale-110 transition-transform" />
          <h3 className="text-xl font-semibold mb-2 text-white">Demo Mode</h3>
          <p className="text-zinc-500 text-sm mb-6">Instantly load Alex's sample study data</p>
          <button 
            onClick={loadDemo}
            className="bg-emerald-500 text-white px-6 py-2.5 rounded-full font-medium hover:bg-emerald-600 transition-colors"
          >
            Start Demo
          </button>
        </div>
      </div>

      <div className="mt-12 w-full max-w-2xl">
        <div className="relative">
          <textarea 
            className="w-full h-32 bg-zinc-900 border border-zinc-800 rounded-2xl p-4 text-sm text-zinc-300 focus:outline-none focus:border-emerald-500/50 transition-colors resize-none"
            placeholder="Or paste raw CSV data here..."
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
          />
          <button 
            onClick={() => parseAndSetData(rawInput)}
            className="absolute bottom-4 right-4 bg-zinc-800 text-white px-4 py-1.5 rounded-lg text-sm hover:bg-zinc-700 transition-colors"
          >
            Process
          </button>
        </div>
      </div>
    </div>
  );

  const Dashboard = () => {
    if (isLoading) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh]">
          <Loader2 className="w-12 h-12 text-emerald-500 animate-spin mb-4" />
          <p className="text-zinc-400 font-medium">Analyzing your learning patterns...</p>
        </div>
      );
    }

    if (!analysis) return null;

    return (
      <div className="space-y-6 animate-in fade-in duration-700">
        <header className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-3xl font-bold text-white">Dashboard</h2>
            <p className="text-zinc-500">Welcome back, Alex. Here's your current progress.</p>
          </div>
          <div className="flex items-center gap-3 bg-zinc-900/50 border border-zinc-800 p-2 rounded-2xl">
            <div className="w-10 h-10 bg-emerald-500 rounded-full flex items-center justify-center font-bold text-black">A</div>
            <div className="pr-4">
              <p className="text-sm font-medium text-white">Alex Johnson</p>
              <p className="text-xs text-zinc-500">Premium Student</p>
            </div>
          </div>
        </header>

        {/* Top Row: Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-3xl relative overflow-hidden">
            <div className="flex justify-between items-start mb-4">
              <h3 className="text-zinc-400 text-sm font-medium uppercase tracking-wider">Momentum Score</h3>
              {analysis.momentumLabel === 'Improving' ? <TrendingUp className="text-emerald-400" /> : 
               analysis.momentumLabel === 'Regressing' ? <TrendingDown className="text-rose-400" /> : <Minus className="text-zinc-400" />}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-5xl font-bold text-white">{analysis.momentumScore}</span>
              <span className={cn(
                "text-sm font-semibold px-2 py-0.5 rounded-full",
                analysis.momentumLabel === 'Improving' ? "bg-emerald-500/10 text-emerald-400" :
                analysis.momentumLabel === 'Regressing' ? "bg-rose-500/10 text-rose-400" : "bg-zinc-800 text-zinc-400"
              )}>
                {analysis.momentumLabel}
              </span>
            </div>
            <div className="mt-4 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
              <div 
                className={cn(
                  "h-full transition-all duration-1000",
                  analysis.momentumLabel === 'Improving' ? "bg-emerald-500" :
                  analysis.momentumLabel === 'Regressing' ? "bg-rose-500" : "bg-zinc-500"
                )} 
                style={{ width: `${analysis.momentumScore}%` }} 
              />
            </div>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-3xl">
            <h3 className="text-zinc-400 text-sm font-medium uppercase tracking-wider mb-4">Mistake Pattern</h3>
            <div className="flex items-center gap-3 mb-2">
              <AlertCircle className={cn(
                "w-6 h-6",
                analysis.mistakePattern.type === 'Careless' ? "text-amber-400" : "text-rose-400"
              )} />
              <span className="text-xl font-bold text-white">{analysis.mistakePattern.type}</span>
            </div>
            <p className="text-zinc-500 text-sm leading-relaxed">
              {analysis.mistakePattern.explanation}
            </p>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-3xl">
            <h3 className="text-zinc-400 text-sm font-medium uppercase tracking-wider mb-4">Focus Queue</h3>
            <div className="space-y-3">
              {analysis.focusQueue.map((topic, i) => (
                <button 
                  key={topic} 
                  onClick={() => handleSendMessage(`Tell me more about my progress in ${topic} and how I can improve.`)}
                  className="w-full flex items-center gap-3 group text-left hover:bg-zinc-800/50 p-1 rounded-lg transition-colors"
                >
                  <span className="w-6 h-6 rounded-full bg-zinc-800 flex items-center justify-center text-xs font-bold text-zinc-400 group-hover:bg-emerald-500 group-hover:text-black transition-colors">
                    {i + 1}
                  </span>
                  <span className="text-zinc-300 font-medium">{topic}</span>
                  <ChevronRight className="w-4 h-4 text-zinc-700 ml-auto group-hover:text-emerald-400 transition-colors" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Gap Alerts */}
        {analysis.gapAlerts.length > 0 && (
          <div className="grid grid-cols-1 gap-4">
            {analysis.gapAlerts.map((alert) => (
              <div key={alert.topic} className="bg-rose-500/10 border border-rose-500/20 p-4 rounded-2xl flex items-center gap-4 animate-in slide-in-from-top duration-500">
                <div className="w-10 h-10 bg-rose-500/20 rounded-full flex items-center justify-center">
                  <Bell className="w-5 h-5 text-rose-400" />
                </div>
                <div>
                  <p className="text-rose-200 font-medium">Gap Detection Alert</p>
                  <p className="text-rose-400/80 text-sm">
                    You haven't studied <span className="font-bold text-rose-300">{alert.topic}</span> in {alert.daysSince} days. Consistency is key!
                  </p>
                </div>
                <button 
                  onClick={() => handleSendMessage(`I noticed I haven't studied ${alert.topic} in ${alert.daysSince} days. What should I review first?`)}
                  className="ml-auto bg-rose-500 text-white text-xs font-bold px-4 py-2 rounded-full hover:bg-rose-600 transition-colors"
                >
                  Review Now
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Middle Row: Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-3xl min-h-[400px]">
            <h3 className="text-white font-bold mb-6 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LayoutDashboard className="w-5 h-5 text-emerald-400" />
                Weakness Bar chart
              </div>
              <span className="text-xs text-zinc-500 font-normal">Sorted by priority</span>
            </h3>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analysis.topicScores} layout="vertical" margin={{ left: 20, right: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" horizontal={false} />
                  <XAxis type="number" hide domain={[0, 100]} />
                  <YAxis 
                    dataKey="topic" 
                    type="category" 
                    stroke="#71717a" 
                    fontSize={12} 
                    tickLine={false} 
                    axisLine={false}
                    width={80}
                  />
                  <Tooltip 
                    cursor={{ fill: '#18181b' }}
                    contentStyle={{ backgroundColor: '#09090b', border: '1px solid #27272a', borderRadius: '12px' }}
                  />
                  <Bar dataKey="averageScore" radius={[0, 4, 4, 0]} barSize={24} label={{ position: 'right', fill: '#a1a1aa', fontSize: 12, formatter: (val: number) => `${val}%` }}>
                    {analysis.topicScores.map((entry, index) => (
                      <Cell 
                        key={`cell-${index}`} 
                        fill={entry.averageScore > 80 ? '#10b981' : entry.averageScore > 60 ? '#f59e0b' : '#ef4444'} 
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-3xl min-h-[400px]">
            <h3 className="text-white font-bold mb-6 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-400" />
              Score Progression
            </h3>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analysis.progressionData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                  <XAxis 
                    dataKey="date" 
                    stroke="#71717a" 
                    fontSize={10} 
                    tickLine={false} 
                    axisLine={false}
                    tickFormatter={(val) => val.split('-').slice(1).join('/')}
                  />
                  <YAxis 
                    stroke="#71717a" 
                    fontSize={10} 
                    tickLine={false} 
                    axisLine={false}
                    domain={[0, 100]}
                  />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#09090b', border: '1px solid #27272a', borderRadius: '12px' }}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="score" 
                    stroke="#10b981" 
                    strokeWidth={3} 
                    dot={{ fill: '#10b981', strokeWidth: 2, r: 4 }}
                    activeDot={{ r: 6, strokeWidth: 0 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Bottom Row: Chat */}
        <div className="grid grid-cols-1 gap-6">
          <div className="bg-zinc-900 border border-zinc-800 p-6 rounded-3xl flex flex-col min-h-[400px]">
            <h3 className="text-white font-bold mb-6 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-emerald-400" />
              AI Tutor Chat
            </h3>
            <div className="flex-1 overflow-y-auto space-y-4 mb-4 pr-2 max-h-[300px] scrollbar-thin scrollbar-thumb-zinc-800">
              {chatMessages.map((msg, i) => (
                <div key={i} className={cn(
                  "flex",
                  msg.role === 'user' ? "justify-end" : "justify-start"
                )}>
                  <div className={cn(
                    "max-w-[85%] p-4 rounded-2xl text-sm",
                    msg.role === 'user' ? "bg-emerald-500 text-white rounded-tr-none" : "bg-zinc-800 text-zinc-300 rounded-tl-none"
                  )}>
                    <Markdown>{msg.text}</Markdown>
                  </div>
                </div>
              ))}
              {isChatLoading && (
                <div className="flex justify-start">
                  <div className="bg-zinc-800 p-4 rounded-2xl rounded-tl-none flex gap-1">
                    <span className="w-1.5 h-1.5 bg-zinc-500 rounded-full animate-bounce" />
                    <span className="w-1.5 h-1.5 bg-zinc-500 rounded-full animate-bounce [animation-delay:0.2s]" />
                    <span className="w-1.5 h-1.5 bg-zinc-500 rounded-full animate-bounce [animation-delay:0.4s]" />
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
            <div className="relative">
              <input 
                type="text"
                placeholder="Ask your tutor anything..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded-2xl py-3 pl-4 pr-12 text-sm text-zinc-300 focus:outline-none focus:border-emerald-500/50 transition-colors"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleSendMessage(e.currentTarget.value);
                    e.currentTarget.value = '';
                  }
                }}
              />
              <button className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-400 hover:text-emerald-300 transition-colors">
                <Send className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-black text-zinc-300 font-sans selection:bg-emerald-500/30">
      {/* Sidebar */}
      <aside className={cn(
        "fixed left-0 top-0 h-full bg-zinc-950 border-r border-zinc-900 transition-all duration-300 z-50",
        isSidebarOpen ? "w-64" : "w-0 -translate-x-full lg:w-20 lg:translate-x-0"
      )}>
        <div className="p-6 flex flex-col h-full">
          <div className="flex items-center gap-3 mb-12">
            <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center">
              <BrainCircuit className="w-5 h-5 text-black" />
            </div>
            {isSidebarOpen && <span className="text-xl font-bold text-white tracking-tight">StudyLens</span>}
          </div>

          <nav className="space-y-2 flex-1">
            <button 
              onClick={() => setStudentData(null)}
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors",
                !studentData ? "bg-emerald-500/10 text-emerald-400" : "text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300"
              )}
            >
              <Upload className="w-5 h-5" />
              {isSidebarOpen && <span className="font-medium">Import</span>}
            </button>
            <button 
              className={cn(
                "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors",
                studentData ? "bg-emerald-500/10 text-emerald-400" : "text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300"
              )}
              disabled={!studentData}
            >
              <LayoutDashboard className="w-5 h-5" />
              {isSidebarOpen && <span className="font-medium">Dashboard</span>}
            </button>
          </nav>

          <button 
            onClick={() => setIsSettingsOpen(true)}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-zinc-500 hover:bg-zinc-900 hover:text-zinc-300 transition-colors"
          >
            <Settings className="w-5 h-5" />
            {isSidebarOpen && <span className="font-medium">Settings</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Toggle */}
      <button 
        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
        className="fixed bottom-6 right-6 lg:hidden z-50 w-12 h-12 bg-emerald-500 text-black rounded-full flex items-center justify-center shadow-lg shadow-emerald-500/20"
      >
        <Menu className="w-6 h-6" />
      </button>

      {/* Main Content */}
      <main className={cn(
        "transition-all duration-300 min-h-screen",
        isSidebarOpen ? "lg:ml-64" : "lg:ml-20"
      )}>
        <div className="max-w-6xl mx-auto p-6 lg:p-12">
          {!studentData ? <Landing /> : <Dashboard />}
        </div>
      </main>

      {/* Settings Modal */}
      {isSettingsOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 w-full max-w-md rounded-3xl p-8 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-2xl font-bold text-white">Settings</h3>
              <button onClick={() => setIsSettingsOpen(false)} className="text-zinc-500 hover:text-white transition-colors">
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-zinc-400 mb-2">Google Gemini API Key</label>
                <input 
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="Enter your API key..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-emerald-500/50 transition-colors"
                />
                <p className="mt-2 text-xs text-zinc-500">
                  Your key is stored only in memory and cleared on refresh.
                </p>
              </div>

              <button 
                onClick={() => {
                  setIsSettingsOpen(false);
                  if (studentData) runAnalysis(studentData);
                }}
                className="w-full bg-emerald-500 text-black font-bold py-3 rounded-xl hover:bg-emerald-400 transition-colors"
              >
                Save Configuration
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
