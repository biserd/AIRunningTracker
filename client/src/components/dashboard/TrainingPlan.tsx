import { useState, useEffect, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { CalendarDays, PlayCircle, Clock, MapPin, Target, Lock, Crown, Loader2, RefreshCw, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useFeatureAccess } from "@/hooks/useSubscription";
import { Link } from "wouter";
import { DirectCheckoutButton } from "@/components/DirectCheckoutButton";
import { buildUpgradeUrl } from "@shared/upgradeIntent";

interface Workout {
  type: string;
  distance: number;
  pace: string;
  description: string;
}

interface TrainingWeek {
  weekNumber: number;
  totalMileage: number;
  workouts: Workout[];
}

interface TrainingPlanProps {
  userId: number;
  batchData?: any;
}

interface TrainingPlanParams {
  weeks: number;
  goal: string;
  daysPerWeek: number;
  targetDistance?: number;
  raceDate?: string;
  fitnessLevel: string;
}

export default function TrainingPlan({ userId, batchData }: TrainingPlanProps) {
  const { canAccessTrainingPlans } = useFeatureAccess();
  const [selectedWeeks, setSelectedWeeks] = useState(4);
  const [dialogOpen, setDialogOpen] = useState(false);
  const { toast } = useToast();
  const [trainingPlan, setTrainingPlan] = useState<TrainingWeek[]>([]);
  
  // Training plan configuration state
  const [goal, setGoal] = useState("general");
  const [daysPerWeek, setDaysPerWeek] = useState(4);
  const [targetDistance, setTargetDistance] = useState("");
  const [raceDate, setRaceDate] = useState("");
  const [fitnessLevel, setFitnessLevel] = useState("intermediate");
  
  // Progress tracking state
  const [elapsedTime, setElapsedTime] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  
  // Status messages that rotate during generation
  const statusMessages = [
    "Analyzing your training history...",
    "Calculating optimal pace zones...",
    "Building weekly workout schedule...",
    "Optimizing progression...",
    "Finalizing your plan..."
  ];

  // Get unit preference from batchData (included in batch response) or fetch separately as fallback
  const { data: userData } = useQuery({
    queryKey: ['user', userId],
    queryFn: () => 
      fetch(`/api/user`, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      }).then(res => res.json()),
    enabled: !!userId && !batchData?.unitPreference,
    staleTime: 0,
  });
  
  // Use unit preference from batchData (preferred) or userData (fallback)
  const unitPref = batchData?.unitPreference || userData?.unitPreference;
  const distanceUnit = (unitPref === 'miles' || unitPref === 'mi') ? 'mi' : 'km';

  // Load existing training plan (only if batchData doesn't already have it)
  const { data: savedPlan } = useQuery({
    queryKey: ['training-plan', userId],
    queryFn: () => apiRequest(`/api/ml/training-plan/${userId}`),
    enabled: canAccessTrainingPlans && !!userId && !batchData?.trainingPlan,
  });
  
  // Both sources now return the array directly:
  // - batchData.trainingPlan is the array (from batch endpoint)
  // - savedPlan.trainingPlan is the array (from dedicated endpoint)
  const planData = batchData?.trainingPlan ?? savedPlan?.trainingPlan;

  // Update local state when saved plan is loaded
  useEffect(() => {
    if (planData && Array.isArray(planData)) {
      setTrainingPlan(planData);
    }
  }, [planData]);
  
  // Cleanup timer on unmount or dialog close
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);
  
  // Also cleanup when dialog closes
  useEffect(() => {
    if (!dialogOpen && timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, [dialogOpen]);

  // Start timer when mutation begins
  const startTimer = () => {
    // Clear any existing interval first to prevent multiple timers
    if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    
    setElapsedTime(0);
    setStatusMessage(statusMessages[0]);
    
    timerRef.current = setInterval(() => {
      setElapsedTime(prev => {
        const newTime = prev + 1;
        // Rotate status messages every 3 seconds
        const messageIndex = Math.min(Math.floor(newTime / 3), statusMessages.length - 1);
        setStatusMessage(statusMessages[messageIndex]);
        return newTime;
      });
    }, 1000);
  };
  
  // Stop timer
  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const generatePlanMutation = useMutation({
    mutationFn: async (params: TrainingPlanParams) => {
      startTimer();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 120000); // 120 second timeout for longer plans
      
      try {
        const token = localStorage.getItem("auth_token");
        const response = await fetch(`/api/ml/training-plan/${userId}`, {
          method: 'POST',
          headers: {
            "X-RunAnalytics-Language":webLanguage,
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(params),
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        
        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.message || `Server error: ${response.status}`);
        }
        
        return await response.json();
      } catch (error: any) {
        clearTimeout(timeoutId);
        if (error.name === 'AbortError') {
          throw new Error('Request timeout - please try again with fewer weeks or a simpler goal.');
        }
        throw error;
      }
    },
    onSuccess: (data) => {
      stopTimer();
      
      // Handle both nested and flat response structures
      const plan = data.trainingPlan?.trainingPlan || data.trainingPlan || data;
      const planArray = Array.isArray(plan) ? plan : [];
      
      // Check if plan is empty
      if (planArray.length === 0) {
        toast({
          title: "Generation incomplete",
          description: "The AI returned an empty plan. Please try again.",
          variant: "destructive",
        });
        return;
      }
      
      // Close dialog and show success FIRST (don't wait for cache invalidation)
      setTrainingPlan(planArray);
      setDialogOpen(false);
      toast({
        title: "Training plan generated",
        description: `Your ${selectedWeeks}-week personalized training plan is ready`,
      });
      
      // Invalidate caches in background (don't block UI)
      queryClient.invalidateQueries({ queryKey: ['training-plan', userId] });
      queryClient.invalidateQueries({ queryKey: ['/api/analytics/batch', userId] });
    },
    onError: (error: any) => {
      stopTimer();
      
      toast({
        title: "Generation failed",
        description: error.message || "Please try again with simpler settings.",
        variant: "destructive",
      });
      
      // Invalidate cache in background in case plan was saved anyway
      queryClient.invalidateQueries({ queryKey: ['training-plan', userId] });
    },
  });

  // Delete training plan mutation
  const deletePlanMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/ml/training-plan/${userId}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error('Failed to delete training plan');
      }
      return response.json();
    },
    onSuccess: () => {
      setTrainingPlan([]);
      queryClient.invalidateQueries({ queryKey: ['training-plan', userId] });
      queryClient.invalidateQueries({ queryKey: ['/api/analytics/batch', userId] });
      toast({
        title: "Training plan deleted",
        description: "You can generate a new plan anytime.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Delete failed",
        description: error.message || "Please try again.",
        variant: "destructive",
      });
    },
  });

  // Show upgrade prompt for Free users, with a safe setup preview: they can
  // explore the full plan configuration, but generation stays gated behind
  // an upgrade CTA that carries their chosen goal back through pricing.
  if (!canAccessTrainingPlans) {
    const goalLabels: Record<string, string> = {
      "5k": "5K", "10k": "10K", "half-marathon": "half marathon",
      "marathon": "marathon", "general": "general fitness",
    };
    const upgradeUrl = buildUpgradeUrl({
      source: "training_plan",
      capability: "training_plans",
      benefitKey: "training_plan",
      returnTo: "/dashboard",
    });
    return (
      <>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent className="sm:max-w-[500px]" data-testid="training-plan-preview-dialog">
            <DialogHeader>
              <DialogTitle className="flex items-center">
                <Target className="mr-2 h-5 w-5 text-strava-orange" />
                Preview Your Training Plan Setup
              </DialogTitle>
              <DialogDescription>
                Set up your plan now: upgrade to Premium to generate it. Your choices carry over.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="preview-goal">Training Goal</Label>
                <Select value={goal} onValueChange={setGoal}>
                  <SelectTrigger id="preview-goal" data-testid="select-goal-preview">
                    <SelectValue placeholder="Select your goal" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="5k">5K Race</SelectItem>
                    <SelectItem value="10k">10K Race</SelectItem>
                    <SelectItem value="half-marathon">Half Marathon</SelectItem>
                    <SelectItem value="marathon">Marathon</SelectItem>
                    <SelectItem value="general">General Fitness</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Plan Duration</Label>
                <div className="grid grid-cols-4 gap-2">
                  {[4, 6, 8, 12].map(weeks => (
                    <Button
                      key={weeks}
                      variant={selectedWeeks === weeks ? "default" : "outline"}
                      size="sm"
                      onClick={() => setSelectedWeeks(weeks)}
                      className={selectedWeeks === weeks ? "bg-strava-orange hover:bg-strava-orange/90" : ""}
                      data-testid={`button-weeks-preview-${weeks}`}
                    >
                      {weeks}w
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="preview-fitness">Current Fitness Level</Label>
                <Select value={fitnessLevel} onValueChange={setFitnessLevel}>
                  <SelectTrigger id="preview-fitness" data-testid="select-fitness-preview">
                    <SelectValue placeholder="Select fitness level" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="beginner">Beginner</SelectItem>
                    <SelectItem value="intermediate">Intermediate</SelectItem>
                    <SelectItem value="advanced">Advanced</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex justify-end space-x-2">
              <Button variant="outline" onClick={() => setDialogOpen(false)} data-testid="button-preview-cancel">
                Cancel
              </Button>
              <DirectCheckoutButton upgradeUrl={upgradeUrl}>
                <Button className="bg-gradient-to-r from-strava-orange to-orange-500 hover:from-orange-600 hover:to-orange-600" data-testid="button-preview-upgrade">
                  <Crown className="h-4 w-4 mr-2" />
                  Unlock plan generation
                </Button>
              </DirectCheckoutButton>
            </div>
          </DialogContent>
        </Dialog>

        <Card data-testid="training-plan-upgrade">
          <CardHeader>
            <CardTitle className="text-xl font-semibold text-charcoal flex items-center">
              <CalendarDays className="mr-2 h-5 w-5 text-strava-orange" />
              AI Training Plans
              <Badge className="ml-2 bg-gradient-to-r from-strava-orange to-orange-500 text-white text-xs">
                <Crown className="h-3 w-3 mr-1" />
                Premium
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-center py-8">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-orange-100 flex items-center justify-center">
                <Lock className="h-8 w-8 text-strava-orange" />
              </div>
              <h3 className="text-lg font-semibold text-charcoal mb-2">Unlock AI Training Plans</h3>
              <p className="text-gray-500 mb-4 max-w-sm mx-auto">
                Get personalized training plans powered by AI that adapt to your goals and fitness level.
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <Button
                  variant="outline"
                  onClick={() => setDialogOpen(true)}
                  data-testid="button-preview-setup"
                >
                  <Target className="h-4 w-4 mr-2" />
                  Preview plan setup
                </Button>
                <DirectCheckoutButton upgradeUrl={upgradeUrl}>
                  <Button className="bg-gradient-to-r from-strava-orange to-orange-500 hover:from-orange-600 hover:to-orange-600" data-testid="button-upgrade-training-plans">
                    Unlock AI Training Plans
                  </Button>
                </DirectCheckoutButton>
              </div>
            </div>
          </CardContent>
        </Card>
      </>
    );
  }

  const getWorkoutTypeColor = (type: string) => {
    switch (type.toLowerCase()) {
      case 'easy run':
        return "bg-green-100 text-green-800 border-green-200";
      case 'tempo run':
        return "bg-orange-100 text-orange-800 border-orange-200";
      case 'speed work':
        return "bg-red-100 text-red-800 border-red-200";
      case 'long run':
        return "bg-blue-100 text-blue-800 border-blue-200";
      case 'interval':
        return "bg-purple-100 text-purple-800 border-purple-200";
      case 'recovery':
        return "bg-gray-100 text-gray-800 border-gray-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const handleOpenDialog = () => {
    setDialogOpen(true);
  };

  const handleGeneratePlan = () => {
    const params: TrainingPlanParams = {
      weeks: selectedWeeks,
      goal,
      daysPerWeek,
      targetDistance: targetDistance ? parseFloat(targetDistance) : undefined,
      raceDate: raceDate || undefined,
      fitnessLevel,
    };
    generatePlanMutation.mutate(params);
  };

  return (
    <>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center">
              <Target className="mr-2 h-5 w-5 text-strava-orange" />
              Configure Your Training Plan
            </DialogTitle>
            <DialogDescription>
              Tell us about your training goals to get a personalized plan
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="goal">Training Goal</Label>
              <Select value={goal} onValueChange={setGoal}>
                <SelectTrigger id="goal" data-testid="select-goal">
                  <SelectValue placeholder="Select your goal" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5k">5K Race</SelectItem>
                  <SelectItem value="10k">10K Race</SelectItem>
                  <SelectItem value="half-marathon">Half Marathon</SelectItem>
                  <SelectItem value="marathon">Marathon</SelectItem>
                  <SelectItem value="general">General Fitness</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="weeks">Plan Duration</Label>
              <div className="grid grid-cols-4 gap-2">
                {[4, 6, 8, 12].map(weeks => (
                  <Button
                    key={weeks}
                    variant={selectedWeeks === weeks ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedWeeks(weeks)}
                    className={selectedWeeks === weeks ? "bg-strava-orange hover:bg-strava-orange/90" : ""}
                    data-testid={`button-weeks-${weeks}`}
                  >
                    {weeks}w
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="days">Training Days per Week</Label>
              <Select value={daysPerWeek.toString()} onValueChange={(v) => setDaysPerWeek(parseInt(v))}>
                <SelectTrigger id="days" data-testid="select-days">
                  <SelectValue placeholder="Select days" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="3">3 days</SelectItem>
                  <SelectItem value="4">4 days</SelectItem>
                  <SelectItem value="5">5 days</SelectItem>
                  <SelectItem value="6">6 days</SelectItem>
                  <SelectItem value="7">7 days</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="fitness">Current Fitness Level</Label>
              <Select value={fitnessLevel} onValueChange={setFitnessLevel}>
                <SelectTrigger id="fitness" data-testid="select-fitness">
                  <SelectValue placeholder="Select fitness level" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="beginner">Beginner</SelectItem>
                  <SelectItem value="intermediate">Intermediate</SelectItem>
                  <SelectItem value="advanced">Advanced</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="distance">Target Weekly Distance (optional)</Label>
              <Input 
                id="distance"
                type="number" 
                placeholder="e.g., 30 miles or km"
                value={targetDistance}
                onChange={(e) => setTargetDistance(e.target.value)}
                data-testid="input-target-distance"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="raceDate">Race Date (optional)</Label>
              <Input 
                id="raceDate"
                type="date" 
                value={raceDate}
                onChange={(e) => setRaceDate(e.target.value)}
                data-testid="input-race-date"
              />
            </div>
          </div>

          {generatePlanMutation.isPending ? (
            <div className="space-y-4 py-4" data-testid="generation-progress">
              <div className="flex items-center justify-center space-x-3">
                <Loader2 className="h-6 w-6 text-strava-orange animate-spin" />
                <div className="text-center">
                  <p className="text-sm font-medium text-charcoal">{statusMessage}</p>
                  <p className="text-xs text-gray-500">{elapsedTime}s elapsed</p>
                </div>
              </div>
              <Progress value={Math.min((elapsedTime / 20) * 100, 95)} className="h-2" />
              <p className="text-xs text-center text-gray-400">
                Typically takes 15-45 seconds depending on plan length
              </p>
            </div>
          ) : (
            <div className="flex justify-end space-x-2">
              <Button 
                variant="outline" 
                onClick={() => setDialogOpen(false)}
                data-testid="button-cancel"
              >
                Cancel
              </Button>
              <Button 
                onClick={handleGeneratePlan}
                disabled={generatePlanMutation.isPending}
                className="bg-strava-orange hover:bg-strava-orange/90"
                data-testid="button-submit-plan"
              >
                Generate Plan
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-semibold text-charcoal flex items-center">
            <CalendarDays className="mr-2 h-5 w-5 text-strava-orange" />
            AI Training Plan
          </CardTitle>
        </CardHeader>
        <CardContent>
          {trainingPlan.length === 0 ? (
          <div className="text-center py-8">
            <CalendarDays className="mx-auto h-12 w-12 text-gray-300 mb-4" />
            <p className="text-gray-600 mb-6">Generate a personalized training plan based on your running data</p>
            
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">Plan Duration</label>
              <div className="flex justify-center space-x-2">
                {[4, 6, 8, 12].map(weeks => (
                  <Button
                    key={weeks}
                    variant={selectedWeeks === weeks ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSelectedWeeks(weeks)}
                    className={selectedWeeks === weeks ? "bg-strava-orange hover:bg-strava-orange/90" : ""}
                    data-testid={`button-duration-${weeks}`}
                  >
                    {weeks} weeks
                  </Button>
                ))}
              </div>
            </div>

            <Button 
              onClick={handleOpenDialog}
              disabled={generatePlanMutation.isPending}
              className="bg-strava-orange hover:bg-strava-orange/90 text-white"
              data-testid="button-generate-plan"
            >
              <PlayCircle className="mr-2 h-4 w-4" />
              Generate Plan
            </Button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-charcoal">
                Your {trainingPlan.length}-Week Training Plan
              </h3>
              <div className="flex items-center space-x-2">
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={handleOpenDialog}
                  disabled={generatePlanMutation.isPending || deletePlanMutation.isPending}
                  data-testid="button-regenerate-plan"
                >
                  <RefreshCw className="mr-1 h-4 w-4" />
                  Regenerate
                </Button>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button 
                      variant="outline" 
                      size="sm"
                      disabled={deletePlanMutation.isPending || generatePlanMutation.isPending}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                      data-testid="button-delete-plan"
                    >
                      <Trash2 className="mr-1 h-4 w-4" />
                      {deletePlanMutation.isPending ? "Deleting..." : "Delete"}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete Training Plan?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Are you sure you want to delete your training plan? This action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction 
                        onClick={() => deletePlanMutation.mutate()}
                        className="bg-red-600 hover:bg-red-700"
                      >
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>

            <div className="grid gap-4">
              {trainingPlan.map((week) => (
                <div key={week.weekNumber} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="font-semibold text-charcoal">Week {week.weekNumber}</h4>
                    <div className="flex items-center space-x-2 text-sm text-gray-600">
                      <MapPin className="h-4 w-4" />
                      <span>{week.totalMileage} total {distanceUnit}</span>
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    {week.workouts.map((workout, index) => (
                      <div key={index} className="flex items-start space-x-3 p-3 bg-gray-50 rounded-lg">
                        <Badge className={getWorkoutTypeColor(workout.type)}>
                          {workout.type}
                        </Badge>
                        
                        <div className="flex-1">
                          <div className="flex items-center space-x-4 mb-1">
                            <div className="flex items-center space-x-1">
                              <MapPin className="h-3 w-3 text-gray-500" />
                              <span className="text-sm font-medium">{workout.distance} {distanceUnit}</span>
                            </div>
                            <div className="flex items-center space-x-1">
                              <Clock className="h-3 w-3 text-gray-500" />
                              <span className="text-sm font-medium">{workout.pace} min/{distanceUnit}</span>
                            </div>
                          </div>
                          <p className="text-sm text-gray-600">{workout.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
    </>
  );
}
import {language as webLanguage} from "@shared/webLanguage";
