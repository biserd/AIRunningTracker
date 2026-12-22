import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Card } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Loader2, Send, Sparkles, TrendingUp, AlertCircle, Activity, PlusCircle, User, ThumbsUp, ThumbsDown, Zap, Target, Heart, Calendar, MapPin, Trophy, CheckCircle2, ExternalLink } from "lucide-react";
import { useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { DirectCheckoutButton } from "@/components/DirectCheckoutButton";
import { TrialOfferDetails, useTrialOffer } from "@/components/TrialOfferDetails";
import { Link } from "wouter";
import { DAY_ONE_COACH_QUESTION, DAY_ONE_COACH_SOURCE, DAY_ONE_COACH_TOOL } from "@shared/dayOneCoach";
import { SignupResultTrialOffer } from "@/components/SignupResultTrialOffer";
import { STARTER_COACH_PROMPT, STARTER_SOURCE } from "@shared/starterJourney";
import { trackStarterAction } from "@/lib/starterJourney";
import { trackFunnelEvent } from "@/lib/analytics";
import { readLoginResult } from "@/lib/toolJourney";
import { publicCoachSource } from "@shared/publicCoach";
import { buildUpgradeUrl } from "@shared/upgradeIntent";
import { FREE_COACH_CHAT_LIMIT_REACHED, FREE_COACH_CHAT_MESSAGES, type CoachChatAllowance } from "@shared/coachChatAllowance";

interface Message {
  id: number;
  conversationId: number;
  role: "user" | "assistant";
  content: string;
  feedback?: "positive" | "negative" | null;
  createdAt: Date;
}

interface Conversation {
  id: number;
  userId: number;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}

interface PageContext {
  pageName: string;
  entrySource?: string;
  pageDescription?: string;
  relevantData?: Record<string, any>;
}

interface ChatPanelProps {
  userId: number;
  onClose?: () => void;
  initialConversationId?: number;
  activityContext?: {
    activityId: number;
    activityName?: string;
  };
  pageContext?: PageContext;
}

// Typing indicator component with animated dots
function TypingIndicator() {
  return (
    <div className="flex items-center gap-1 px-2 py-1">
      <motion.div
        className="w-2 h-2 bg-purple-400 rounded-full"
        animate={{ y: [0, -4, 0] }}
        transition={{ duration: 0.6, repeat: Infinity, delay: 0 }}
      />
      <motion.div
        className="w-2 h-2 bg-purple-400 rounded-full"
        animate={{ y: [0, -4, 0] }}
        transition={{ duration: 0.6, repeat: Infinity, delay: 0.15 }}
      />
      <motion.div
        className="w-2 h-2 bg-purple-400 rounded-full"
        animate={{ y: [0, -4, 0] }}
        transition={{ duration: 0.6, repeat: Infinity, delay: 0.3 }}
      />
    </div>
  );
}

// Blinking cursor component
function BlinkingCursor() {
  return (
    <motion.span
      className="inline-block w-0.5 h-4 bg-purple-500 ml-0.5"
      animate={{ opacity: [1, 0, 1] }}
      transition={{ duration: 0.8, repeat: Infinity }}
    />
  );
}

// Follow-up suggestion chips
function FollowUpSuggestions({ 
  onSuggestionClick, 
  lastMessageContent 
}: { 
  onSuggestionClick: (text: string) => void;
  lastMessageContent?: string;
}) {
  // Generate context-aware suggestions based on last message
  const getSuggestions = () => {
    const content = lastMessageContent?.toLowerCase() || "";
    
    if (content.includes("pace") || content.includes("speed") || content.includes("faster")) {
      return [
        { icon: Zap, text: "How can I improve my speed?", color: "text-yellow-500" },
        { icon: Target, text: "What's a good pace for my next race?", color: "text-blue-500" },
      ];
    }
    if (content.includes("injury") || content.includes("pain") || content.includes("hurt")) {
      return [
        { icon: Heart, text: "How long should I rest?", color: "text-red-500" },
        { icon: Activity, text: "What exercises can help recovery?", color: "text-green-500" },
      ];
    }
    if (content.includes("training") || content.includes("plan") || content.includes("week")) {
      return [
        { icon: TrendingUp, text: "Am I training enough?", color: "text-blue-500" },
        { icon: Target, text: "What should I focus on next?", color: "text-purple-500" },
      ];
    }
    // Default suggestions
    return [
      { icon: TrendingUp, text: "How am I progressing?", color: "text-blue-500" },
      { icon: Target, text: "What's my biggest weakness?", color: "text-orange-500" },
    ];
  };

  const suggestions = getSuggestions();

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
      className="flex flex-wrap gap-2 mt-3"
    >
      {suggestions.map((suggestion, idx) => (
        <Button
          key={idx}
          variant="outline"
          size="sm"
          onClick={() => onSuggestionClick(suggestion.text)}
          className="text-xs border-purple-200 hover:bg-purple-50 dark:border-purple-800 dark:hover:bg-purple-950 group"
          data-testid={`button-suggestion-${idx}`}
        >
          <suggestion.icon className={cn("w-3 h-3 mr-1.5", suggestion.color)} />
          <span className="text-slate-600 dark:text-slate-300 group-hover:text-purple-600 dark:group-hover:text-purple-400">
            {suggestion.text}
          </span>
        </Button>
      ))}
    </motion.div>
  );
}

interface PlanProposal {
  goalType: string;
  raceDate?: string;
  raceName?: string;
  goalTimeTarget?: string;
  experienceLevel?: string;
  terrainType?: string;
  includeSpeedwork?: boolean;
  includeLongRuns?: boolean;
  preferredRunDays?: string[];
  constraints?: string;
}

const goalTypeLabels: Record<string, string> = {
  "5k": "5K",
  "10k": "10K",
  half_marathon: "Half Marathon",
  marathon: "Marathon",
  "50k": "50K Ultra",
  "50_mile": "50 Mile Ultra",
  "100k": "100K Ultra",
  "100_mile": "100 Mile Ultra",
  general_fitness: "General Fitness",
};

const validGoalTypes = new Set(["5k", "10k", "half_marathon", "marathon", "50k", "50_mile", "100k", "100_mile", "general_fitness"]);

function parsePlanProposals(content: string): { text: string; proposals: PlanProposal[] } {
  const proposals: PlanProposal[] = [];
  const text = content.replace(/:::plan-proposal(\{[\s\S]*?\}):::/g, (_, json) => {
    try {
      const parsed = JSON.parse(json);
      if (parsed.goalType && validGoalTypes.has(parsed.goalType)) {
        proposals.push(parsed);
      }
    } catch (e) {
      // Silently ignore malformed JSON
    }
    return "";
  }).trim();
  return { text, proposals };
}

function PlanProposalCard({ proposal, onCreated }: { proposal: PlanProposal; onCreated: (planId: number) => void }) {
  const [status, setStatus] = useState<"idle" | "creating" | "success" | "error">("idle");
  const [planId, setPlanId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [, navigate] = useLocation();

  const handleCreate = async () => {
    setStatus("creating");
    try {
      const res = await apiRequest("/api/training/plans/generate", "POST", {
        goalType: proposal.goalType,
        raceDate: proposal.raceDate || undefined,
        raceName: proposal.raceName || undefined,
        goalTimeTarget: proposal.goalTimeTarget || undefined,
        experienceLevel: proposal.experienceLevel || "intermediate",
        terrainType: proposal.terrainType || undefined,
        includeSpeedwork: proposal.includeSpeedwork ?? true,
        includeLongRuns: proposal.includeLongRuns ?? true,
        preferredRunDays: proposal.preferredRunDays || undefined,
        constraints: proposal.constraints || undefined,
      });
      setPlanId(res.planId);
      setStatus("success");
      queryClient.invalidateQueries({ queryKey: ["/api/training/plans"] });
      onCreated(res.planId);
    } catch (e: any) {
      setErrorMsg(e.message || "Failed to create plan");
      setStatus("error");
    }
  };

  const raceDate = proposal.raceDate ? new Date(proposal.raceDate + "T00:00:00") : null;

  return (
    <Card className="my-3 overflow-hidden border-purple-200 dark:border-purple-800 bg-gradient-to-br from-purple-50 to-indigo-50 dark:from-purple-950/30 dark:to-indigo-950/30">
      <div className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-purple-600" />
          <span className="font-semibold text-sm text-purple-900 dark:text-purple-200">Training Plan Proposal</span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
            <Target className="w-3.5 h-3.5 text-purple-500" />
            <span>{goalTypeLabels[proposal.goalType] || proposal.goalType}</span>
          </div>
          {raceDate && (
            <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
              <Calendar className="w-3.5 h-3.5 text-purple-500" />
              <span>{format(raceDate, "MMM d, yyyy")}</span>
            </div>
          )}
          {proposal.raceName && (
            <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 col-span-2">
              <MapPin className="w-3.5 h-3.5 text-purple-500" />
              <span>{proposal.raceName}</span>
            </div>
          )}
          {proposal.goalTimeTarget && (
            <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
              <Zap className="w-3.5 h-3.5 text-purple-500" />
              <span>Target: {proposal.goalTimeTarget}</span>
            </div>
          )}
          {proposal.terrainType && proposal.terrainType !== "road" && (
            <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
              <Activity className="w-3.5 h-3.5 text-purple-500" />
              <span className="capitalize">{proposal.terrainType}</span>
            </div>
          )}
        </div>

        {status === "idle" && (
          <Button
            onClick={handleCreate}
            className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white text-sm"
            size="sm"
          >
            <Sparkles className="w-4 h-4 mr-2" />
            Create This Plan
          </Button>
        )}
        {status === "creating" && (
          <Button disabled className="w-full text-sm" size="sm">
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            Creating your plan...
          </Button>
        )}
        {status === "success" && planId && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-green-700 dark:text-green-400 text-sm font-medium">
              <CheckCircle2 className="w-4 h-4" />
              Plan created successfully!
            </div>
            <Button
              variant="outline"
              size="sm"
              className="w-full text-sm border-purple-300 text-purple-700 hover:bg-purple-50 dark:border-purple-700 dark:text-purple-300 dark:hover:bg-purple-950"
              onClick={() => navigate(`/training-plans/${planId}`)}
            >
              <ExternalLink className="w-4 h-4 mr-2" />
              View Your Plan
            </Button>
          </div>
        )}
        {status === "error" && (
          <div className="space-y-2">
            <p className="text-xs text-red-600 dark:text-red-400">{errorMsg}</p>
            <Button onClick={handleCreate} variant="outline" size="sm" className="w-full text-sm">
              Try Again
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

function MessageContent({ content, onPlanCreated }: { content: string; onPlanCreated: (planId: number) => void }) {
  const { text, proposals } = parsePlanProposals(content);
  return (
    <>
      {text && (
        <ReactMarkdown remarkPlugins={[remarkGfm]}>
          {text}
        </ReactMarkdown>
      )}
      {proposals.map((proposal, i) => (
        <PlanProposalCard key={i} proposal={proposal} onCreated={onPlanCreated} />
      ))}
    </>
  );
}

export function ChatPanel({ userId, onClose, initialConversationId, activityContext, pageContext }: ChatPanelProps) {
  const fromDayOne = pageContext?.entrySource === DAY_ONE_COACH_SOURCE;
  const fromStarter = pageContext?.entrySource === STARTER_SOURCE;
  const publicEntry = publicCoachSource(pageContext?.entrySource);
  const [currentConversationId, setCurrentConversationId] = useState<number | null>(initialConversationId || null);
  const [inputMessage, setInputMessage] = useState(()=>{
    if(initialConversationId)return "";
    if(publicEntry==="race_predictor_result"){
      const result=readLoginResult();
      if(result?.source===publicEntry&&result.path==="/tools/race-predictor"){
        return result.summary.slice(0,320)+"\nWhat pace should I practice next, and how can I tell whether this goal is realistic?";
      }
    }
    return fromStarter ? STARTER_COACH_PROMPT : "";
  });
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMessage, setStreamingMessage] = useState("");
  const [isWaitingForResponse, setIsWaitingForResponse] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const sendingRef = useRef(false);
  const allowanceKey = ["/api/chat/allowance", userId] as const;
  const allowance = useQuery<CoachChatAllowance>({
    queryKey: allowanceKey,
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
  const remaining = allowance.data?.remaining;
  const atLimit = remaining === 0;
  const canSend = remaining !== undefined && !atLimit && !allowance.isError;

  // Fetch conversations
  const { data: conversations = [] } = useQuery<Conversation[]>({
    queryKey: ["/api/chat/conversations", userId],
    queryFn: () => fetch(`/api/chat/conversations/${userId}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("auth_token")}` }
    }).then(res => res.ok ? res.json() : []),
    enabled: !!userId,
  });

  // Fetch messages for current conversation
  const { data: messages = [], isLoading: isLoadingMessages } = useQuery<Message[]>({
    queryKey: [`/api/chat/${currentConversationId}/messages`],
    enabled: !!currentConversationId,
  });

  // Create conversation mutation
  const createConversationMutation = useMutation({
    mutationFn: async (title: string) => {
      return apiRequest("/api/chat/conversations", "POST", { title });
    },
    onSuccess: (newConversation: Conversation) => {
      queryClient.invalidateQueries({ queryKey: ["/api/chat/conversations", userId] });
      setCurrentConversationId(newConversation.id);
    },
  });

  // Feedback mutation
  const feedbackMutation = useMutation({
    mutationFn: async ({ messageId, feedback }: { messageId: number; feedback: "positive" | "negative" | null }) => {
      return apiRequest(`/api/chat/messages/${messageId}/feedback`, "PATCH", { feedback });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/chat/${currentConversationId}/messages`] });
    },
  });

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingMessage, isStreaming]);

  // Set conversation ID from props
  useEffect(() => {
    if (initialConversationId) {
      setCurrentConversationId(initialConversationId);
    }
  }, [initialConversationId]);

  // Get current conversation details
  const currentConversation = conversations.find(c => c.id === currentConversationId);

  const handleNewChat = () => {
    setCurrentConversationId(null);
    setInputMessage("");
    setStreamingMessage("");
  };

  // Example prompts
  const examplePrompts = [
    { icon: TrendingUp, text: "Why am I running slower lately?", color: "text-blue-500" },
    { icon: Sparkles, text: "Am I improving over time?", color: "text-purple-500" },
    { icon: AlertCircle, text: "What's my injury risk?", color: "text-orange-500" },
    { icon: Activity, text: "How should I train this week?", color: "text-green-500" },
  ];

  const handleSendMessage = async (message: string) => {
    if (!message.trim() || !canSend || sendingRef.current) return;
    sendingRef.current = true;
    let conversationId = currentConversationId;
    setInputMessage("");
    setIsWaitingForResponse(true);
    setIsStreaming(true);
    setStreamingMessage("");
    setChatError(null);

    try {
      if (!conversationId) {
        const newConversation = await createConversationMutation.mutateAsync(message.slice(0, 50));
        conversationId = newConversation.id;
      }
      const token = localStorage.getItem("auth_token");
      const response = await fetch(`/api/chat/${conversationId}/messages`, {
        method: "POST",
        headers: {
          "X-RunAnalytics-Language":webLanguage,
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify({ 
          message,
          context: {
            ...(activityContext ? { activityId: activityContext.activityId } : {}),
            ...(fromDayOne ? { page: { pageName: "Dashboard", entrySource: DAY_ONE_COACH_SOURCE } } : pageContext ? { page: pageContext } : {})
          }
        }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => null);
        if (response.status === 403 && error?.code === FREE_COACH_CHAT_LIMIT_REACHED) {
          queryClient.setQueryData<CoachChatAllowance>(allowanceKey, { remaining: 0 });
          setInputMessage(message);
          return;
        }
        throw new Error(error?.message || "The message could not be sent.");
      }

      if (!response.body) {
        throw new Error("No response body");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let streamCompleted = false;
      let gotReply = false;
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.trim().startsWith("data: ")) {
            try {
              const jsonStr = line.slice(line.indexOf("data: ") + 6);
              const data = JSON.parse(jsonStr);
              
              if (data.type === "chunk") {
                if (typeof data.content === "string" && data.content.trim()) gotReply = true;
                setIsWaitingForResponse(false);
                setStreamingMessage((prev) => prev + data.content);
              } else if (data.type === "complete") {
                streamCompleted = true;
              } else if (data.type === "error") {
                setChatError(data.message || "Something went wrong. Please try again.");
              }
            } catch (e) {
              if (line.length > 2) {
                console.warn("SSE parse error:", e, "Line:", line);
              }
            }
          }
        }
      }

      if (!streamCompleted) {
        setChatError(current => current || "The reply was interrupted. Please try again.");
      }
      if (streamCompleted && gotReply && fromStarter) trackStarterAction(userId, "coach_replied");
      if (streamCompleted && gotReply && publicEntry) trackFunnelEvent("tool_completed", { source: publicEntry, capability: "ai_coach" }, { oncePerSession: true, dedupeParts: [publicEntry, "ai_coach"] });
    } catch (error) {
      setInputMessage(message);
      setChatError(error instanceof Error ? error.message : "The message could not be sent.");
    } finally {
      // Refresh the saved reply before replacing the composer with an upgrade prompt.
      await Promise.all([
        conversationId ? queryClient.invalidateQueries({ queryKey: [`/api/chat/${conversationId}/messages`] }) : undefined,
        queryClient.invalidateQueries({ queryKey: allowanceKey }),
        queryClient.invalidateQueries({ queryKey: ["/api/chat/summaries?limit=3"] }),
      ]);
      setIsStreaming(false);
      setIsWaitingForResponse(false);
      setStreamingMessage("");
      sendingRef.current = false;
    }
  };

  const handleExampleClick = (prompt: string) => {
    handleSendMessage(prompt);
  };

  const handleFeedback = (messageId: number, feedback: "positive" | "negative") => {
    const currentMessage = messages.find(m => m.id === messageId);
    // Toggle off if same feedback, otherwise set new feedback
    const newFeedback = currentMessage?.feedback === feedback ? null : feedback;
    feedbackMutation.mutate({ messageId, feedback: newFeedback });
  };

  // Show example prompts if no conversation is active
  const showExamples = canSend && !currentConversationId && messages.length === 0 && !isStreaming;

  // Get last assistant message for follow-up suggestions
  const lastAssistantMessage = [...messages].reverse().find(m => m.role === "assistant");
  const hasDayOneAnswer = fromDayOne && Boolean(lastAssistantMessage?.content.trim()) && !isStreaming;
  const showFollowUpSuggestions = canSend && !isStreaming && messages.length > 0 && lastAssistantMessage;

  return (
    <TooltipProvider>
      <div className="flex flex-col h-full bg-gradient-to-br from-slate-50 to-white dark:from-slate-950 dark:to-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center flex-shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Running Coach</h2>
                {currentConversation && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {currentConversation.title || "Conversation"} • {format(new Date(currentConversation.createdAt), 'MMM d')}
                  </p>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {currentConversationId && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleNewChat}
                disabled={isStreaming || atLimit}
                className="text-purple-600 border-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950"
                data-testid="button-new-chat"
              >
                <PlusCircle className="w-4 h-4 mr-1" />
                New Chat
              </Button>
            )}
            {onClose && (
              <Button variant="ghost" size="sm" onClick={onClose} data-testid="button-close-chat">
                ✕
              </Button>
            )}
          </div>
        </div>

        {/* Messages */}
        <ScrollArea className="flex-1 p-4">
          {showExamples ? (
            <div className="space-y-4">
              {fromDayOne && <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-teal-950" data-testid="day-one-coach-starter">
                <p className="mb-2 text-sm font-semibold">A simple question to get started</p>
                <Button className="h-auto w-full justify-start whitespace-normal text-left" variant="outline" onClick={() => handleExampleClick(DAY_ONE_COACH_QUESTION)}>
                  {DAY_ONE_COACH_QUESTION}
                </Button>
              </div>}
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Ask me anything about your running performance, training, or goals:
              </p>
              {examplePrompts.map((prompt, index) => (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.1 }}
                >
                  <Card
                    className="p-4 cursor-pointer hover:shadow-md transition-all bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-purple-300 dark:hover:border-purple-700"
                    onClick={() => handleExampleClick(prompt.text)}
                    data-testid={`card-example-prompt-${index}`}
                  >
                    <div className="flex items-center gap-3">
                      <prompt.icon className={cn("w-5 h-5", prompt.color)} />
                      <span className="text-sm text-slate-700 dark:text-slate-300">{prompt.text}</span>
                    </div>
                  </Card>
                </motion.div>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {isLoadingMessages ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-purple-500" />
                </div>
              ) : (
                <AnimatePresence mode="popLayout">
                  {messages.map((msg) => (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 20, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ type: "spring", stiffness: 500, damping: 30 }}
                      className={cn(
                        "flex gap-3",
                        msg.role === "user" ? "justify-end" : "justify-start"
                      )}
                      data-testid={`message-${msg.role}-${msg.id}`}
                    >
                      {/* AI Avatar */}
                      {msg.role === "assistant" && (
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center flex-shrink-0">
                          <Sparkles className="w-4 h-4 text-white" />
                        </div>
                      )}
                      
                      <div className="flex flex-col max-w-[75%]">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div
                              className={cn(
                                "rounded-2xl px-4 py-2.5 transition-all",
                                msg.role === "user"
                                  ? "bg-gradient-to-r from-purple-500 to-indigo-500 text-white rounded-br-md"
                                  : "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white rounded-bl-md shadow-sm"
                              )}
                            >
                              {msg.role === "assistant" ? (
                                <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-ul:my-1 prose-li:my-0.5">
                                  <MessageContent content={msg.content} onPlanCreated={(id) => queryClient.invalidateQueries({ queryKey: ["/api/training/plans"] })} />
                                </div>
                              ) : (
                                <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                              )}
                            </div>
                          </TooltipTrigger>
                          <TooltipContent side="bottom" className="text-xs">
                            {format(new Date(msg.createdAt), 'MMM d, h:mm a')}
                          </TooltipContent>
                        </Tooltip>
                        
                        {/* Feedback buttons for assistant messages */}
                        {msg.role === "assistant" && (
                          <motion.div 
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: 0.5 }}
                            className="flex items-center gap-1 mt-1 ml-1"
                          >
                            <Button
                              variant="ghost"
                              size="sm"
                              className={cn(
                                "h-6 w-6 p-0 hover:bg-green-100 dark:hover:bg-green-900/30",
                                msg.feedback === "positive" && "bg-green-100 dark:bg-green-900/30 text-green-600"
                              )}
                              onClick={() => handleFeedback(msg.id, "positive")}
                              data-testid={`button-feedback-positive-${msg.id}`}
                            >
                              <ThumbsUp className={cn("w-3 h-3", msg.feedback === "positive" ? "text-green-600" : "text-slate-400")} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className={cn(
                                "h-6 w-6 p-0 hover:bg-red-100 dark:hover:bg-red-900/30",
                                msg.feedback === "negative" && "bg-red-100 dark:bg-red-900/30 text-red-600"
                              )}
                              onClick={() => handleFeedback(msg.id, "negative")}
                              data-testid={`button-feedback-negative-${msg.id}`}
                            >
                              <ThumbsDown className={cn("w-3 h-3", msg.feedback === "negative" ? "text-red-600" : "text-slate-400")} />
                            </Button>
                          </motion.div>
                        )}
                      </div>

                      {/* User Avatar */}
                      {msg.role === "user" && (
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-slate-400 to-slate-600 flex items-center justify-center flex-shrink-0">
                          <User className="w-4 h-4 text-white" />
                        </div>
                      )}
                    </motion.div>
                  ))}

                  {/* Typing indicator */}
                  {isWaitingForResponse && !streamingMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="flex gap-3 justify-start"
                      data-testid="typing-indicator"
                    >
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center flex-shrink-0">
                        <Sparkles className="w-4 h-4 text-white" />
                      </div>
                      <div className="bg-slate-100 dark:bg-slate-800 rounded-2xl rounded-bl-md px-4 py-3 shadow-sm">
                        <TypingIndicator />
                      </div>
                    </motion.div>
                  )}

                  {/* Streaming message with blinking cursor */}
                  {streamingMessage && (
                    <motion.div
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex gap-3 justify-start"
                      data-testid="message-streaming"
                    >
                      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center flex-shrink-0">
                        <Sparkles className="w-4 h-4 text-white" />
                      </div>
                      <div className="max-w-[75%] rounded-2xl rounded-bl-md px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm">
                        <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-ul:my-1 prose-li:my-0.5">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {streamingMessage.replace(/:::plan-proposal[\s\S]*?:::/g, "").trim()}
                          </ReactMarkdown>
                          <BlinkingCursor />
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {/* Follow-up suggestions */}
                  {showFollowUpSuggestions && (
                    <FollowUpSuggestions 
                      onSuggestionClick={handleSendMessage}
                      lastMessageContent={lastAssistantMessage?.content}
                    />
                  )}
                </AnimatePresence>
              )}
              {hasDayOneAnswer && <SignupResultTrialOffer after="answer" />}
              <div ref={messagesEndRef} />
            </div>
          )}
        </ScrollArea>

        {/* Chat error banner */}
        {chatError && (
          <div className="mx-4 mb-2 flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-800 dark:border-orange-800/40 dark:bg-orange-950/30 dark:text-orange-300">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
            <span>{chatError}</span>
          </div>
        )}

        {/* Input */}
        {atLimit && !isStreaming ? (
          fromDayOne ? (
            <div className="border-t p-4 text-sm">
              <p>You’ve used your free coach messages.</p>
              <Link className="mt-2 inline-flex font-semibold text-teal-800 underline" href={DAY_ONE_COACH_TOOL}>Get a free race prediction instead</Link>
            </div>
          ) : <ChatUpgrade activityId={activityContext?.activityId} compact={pageContext?.pageName === "Dashboard"} source={publicEntry} />
        ) : <div className="p-4 border-t border-slate-200 dark:border-slate-800">
          {typeof remaining === "number" && remaining > 0 && (
            <p role="status" className="mb-2 text-xs text-slate-600 dark:text-slate-400">
              {remaining} of {FREE_COACH_CHAT_MESSAGES} free messages left
            </p>
          )}
          {allowance.isError && (
            <div role="alert" className="mb-2 flex items-center justify-between gap-2 text-sm">
              Couldn’t check chat availability.
              <Button variant="outline" size="sm" onClick={() => allowance.refetch()}>Retry</Button>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage(inputMessage);
            }}
            className="flex gap-2 items-end"
          >
            <textarea
              value={inputMessage}
              onChange={(e) => {
                setInputMessage(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  handleSendMessage(inputMessage);
                }
              }}
              placeholder={allowance.isPending ? "Checking chat availability…" : "Ask about your running…"}
              disabled={isStreaming || !canSend}
              rows={2}
              className="flex-1 resize-none rounded-xl border border-slate-300 dark:border-slate-600 focus:border-purple-400 focus:ring-purple-400 focus:ring-1 focus:outline-none bg-transparent px-3 py-2 text-sm dark:text-white placeholder:text-slate-400"
              data-testid="input-chat-message"
            />
            <Button
              type="submit"
              disabled={!inputMessage.trim() || isStreaming || !canSend}
              size="icon"
              className="rounded-full bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 flex-shrink-0"
              data-testid="button-send-message"
            >
              {isStreaming ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </Button>
          </form>
        </div>}
      </div>
    </TooltipProvider>
  );
}

function ChatUpgrade({ activityId, compact, source }: { activityId?: number; compact?: boolean; source?: ReturnType<typeof publicCoachSource> }) {
  const { data: trialOffer } = useTrialOffer();
  const upgradeUrl = buildUpgradeUrl({
    source: activityId ? "activity_ask_coach" : source ?? "floating_ai_coach",
    capability: "ai_coach",
    benefitKey: "ai_coach",
    activityId,
    returnTo: window.location.pathname,
  });

  return (
    <div className="max-h-[45%] shrink-0 overflow-y-auto border-t border-purple-200 p-4 dark:border-purple-800">
      <p role="status" className="font-semibold">You’ve used all {FREE_COACH_CHAT_MESSAGES} free messages</p>
      <p className="mb-3 mt-1 text-sm text-slate-600 dark:text-slate-400">Upgrade to Premium to keep chatting with your running coach.</p>
      <DirectCheckoutButton upgradeUrl={upgradeUrl}>
        <Button className="bg-purple-700 text-white hover:bg-purple-800" data-testid="button-upgrade-to-premium">
          {trialOffer?.trialEligible ? "Start 7-day free trial" : "Upgrade to Premium"}
        </Button>
      </DirectCheckoutButton>
      <TrialOfferDetails compact={compact} className="mt-3" benefit="ongoing AI coaching and training insights." />
    </div>
  );
}
import {language as webLanguage} from "@shared/webLanguage";
