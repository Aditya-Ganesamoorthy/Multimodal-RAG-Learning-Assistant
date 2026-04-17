import React from "react";
import { useGetLessonAnalytics, getGetLessonAnalyticsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Loader2, Brain, CheckCircle, Target, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";

export function LessonAnalytics({ lessonId }: { lessonId: string }) {
  const { data: analytics, isLoading, error } = useGetLessonAnalytics(lessonId, {
    query: { enabled: !!lessonId, queryKey: getGetLessonAnalyticsQueryKey(lessonId) }
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !analytics) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        Analytics not available yet. Complete some quizzes to generate data.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Average Mastery</CardDescription>
            <CardTitle className="text-3xl flex items-center gap-2">
              {Math.round(analytics.averageMastery * 100)}%
              <Brain className="w-6 h-6 text-primary" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Progress value={analytics.averageMastery * 100} className="h-2 mt-2" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Completed Quizzes</CardDescription>
            <CardTitle className="text-3xl flex items-center gap-2">
              {analytics.completedQuizzes}
              <CheckCircle className="w-6 h-6 text-green-500" />
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Weak Concepts</CardDescription>
            <CardTitle className="text-3xl flex items-center gap-2 text-destructive">
              {analytics.weakConcepts.length}
              <Target className="w-6 h-6" />
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-primary" />
              Topic Progress
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {analytics.topicProgress.map((tp, i) => (
              <div key={i} className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="font-medium text-foreground">{tp.topic}</span>
                  <span className="text-muted-foreground">{Math.round(tp.mastery * 100)}%</span>
                </div>
                <Progress value={tp.mastery * 100} className="h-2" />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Needs Review</CardTitle>
          </CardHeader>
          <CardContent>
            {analytics.weakConcepts.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                Great job! No weak concepts identified yet.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {analytics.weakConcepts.map((concept, i) => (
                  <Badge key={i} variant="outline" className="px-3 py-2 text-sm justify-start border-destructive/30 bg-destructive/5">
                    {concept}
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
