import React, { useState } from "react";
import { useGenerateQuiz, useSubmitQuiz } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Loader2, PlayCircle, CheckCircle2, XCircle, RefreshCw, Zap } from "lucide-react";
import { Quiz, QuizResult, QuizRequestDifficulty } from "@workspace/api-client-react";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

const ADAPTIVE_LEVELS = [
  {
    difficulty: QuizRequestDifficulty.easy,
    label: "Easy",
    count: 10,
    description: "10 recall & definition questions",
    color: "text-green-500",
    badgeVariant: "outline" as const,
  },
  {
    difficulty: QuizRequestDifficulty.medium,
    label: "Medium",
    count: 20,
    description: "20 comprehension & application questions",
    color: "text-yellow-500",
    badgeVariant: "outline" as const,
  },
  {
    difficulty: QuizRequestDifficulty.hard,
    label: "Hard",
    count: 30,
    description: "30 analysis & synthesis questions",
    color: "text-red-500",
    badgeVariant: "outline" as const,
  },
];

export function LessonQuiz({ lessonId }: { lessonId: string }) {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizResult | null>(null);

  const generateMutation = useGenerateQuiz();
  const submitMutation = useSubmitQuiz();

  const handleStart = (difficulty: QuizRequestDifficulty, count: number) => {
    setResult(null);
    setAnswers({});
    generateMutation.mutate(
      { lessonId, data: { difficulty, count } },
      { onSuccess: setQuiz }
    );
  };

  const handleSubmit = () => {
    if (!quiz) return;
    const formattedAnswers = Object.entries(answers).map(([questionId, selectedIndex]) => ({
      questionId,
      selectedIndex,
    }));
    submitMutation.mutate(
      { lessonId, data: { quizId: quiz.id, answers: formattedAnswers } },
      { onSuccess: setResult }
    );
  };

  if (!quiz && !generateMutation.isPending) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4 text-center border border-dashed rounded-xl bg-card/50">
        <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center text-primary mb-6">
          <Zap className="w-8 h-8" />
        </div>
        <h3 className="text-2xl font-bold mb-2">Adaptive Quiz</h3>
        <p className="text-muted-foreground mb-8 max-w-md">
          Choose your difficulty level. The quiz generates questions matched to the video content at the selected level.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-2xl">
          {ADAPTIVE_LEVELS.map((level) => (
            <button
              key={level.difficulty}
              onClick={() => handleStart(level.difficulty, level.count)}
              className="flex flex-col items-center gap-3 p-6 rounded-xl border border-border hover:border-primary/50 hover:bg-primary/5 transition-all group cursor-pointer"
            >
              <span className={`text-2xl font-bold ${level.color}`}>{level.label}</span>
              <span className="text-xs text-muted-foreground text-center leading-relaxed">{level.description}</span>
              <Badge variant="secondary" className="text-xs mt-1">{level.count} questions</Badge>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (generateMutation.isPending) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <Loader2 className="w-10 h-10 animate-spin text-primary mb-4" />
        <h3 className="text-lg font-medium">Generating Adaptive Quiz...</h3>
        <p className="text-sm text-muted-foreground">Building difficulty-matched questions from the video content.</p>
      </div>
    );
  }

  if (result && quiz) {
    const nextLevel = ADAPTIVE_LEVELS.find((l) => l.difficulty === result.nextDifficulty) ?? ADAPTIVE_LEVELS[1];
    return (
      <div className="space-y-8 max-w-3xl mx-auto">
        <Card className="border-primary/20 overflow-hidden">
          <div className="bg-primary/10 p-8 text-center border-b border-primary/10">
            <h2 className="text-3xl font-bold mb-2">Score: {result.percentage}%</h2>
            <p className="text-muted-foreground">{result.score} out of {result.total} correct</p>
          </div>
          <CardContent className="pt-6">
            <h4 className="font-semibold mb-2">Feedback</h4>
            <p className="text-sm text-muted-foreground mb-6">{result.feedback}</p>
            {result.weakConcepts.length > 0 && (
              <div className="mb-6">
                <h4 className="font-semibold text-sm mb-3">Concepts to Review:</h4>
                <div className="flex flex-wrap gap-2">
                  {result.weakConcepts.map((c, i) => (
                    <Badge key={i} variant="destructive" className="opacity-90">{c}</Badge>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
          <CardFooter className="bg-muted/30 border-t py-4 flex justify-between items-center">
            <span className="text-sm text-muted-foreground">
              Recommended next: <span className="font-semibold capitalize text-foreground">{nextLevel.label}</span>
            </span>
            <Button
              onClick={() => handleStart(nextLevel.difficulty, nextLevel.count)}
              size="sm"
              className="gap-2"
            >
              <RefreshCw className="w-4 h-4" /> Try {nextLevel.label}
            </Button>
          </CardFooter>
        </Card>

        <div className="space-y-6">
          <h3 className="font-bold text-xl">Review Answers</h3>
          {quiz.questions.map((q, i) => {
            const userAnswer = answers[q.id];
            const isCorrect = userAnswer === q.correctIndex;
            return (
              <Card key={q.id} className={isCorrect ? "border-green-500/30" : "border-destructive/30"}>
                <CardHeader className="pb-3">
                  <div className="flex gap-3">
                    <div className="mt-1 shrink-0">
                      {isCorrect ? (
                        <CheckCircle2 className="w-5 h-5 text-green-500" />
                      ) : (
                        <XCircle className="w-5 h-5 text-destructive" />
                      )}
                    </div>
                    <div>
                      <Badge variant="outline" className="mb-2 text-xs">{q.concept}</Badge>
                      <CardTitle className="text-base font-medium leading-snug">{i + 1}. {q.question}</CardTitle>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 ml-8 mb-4">
                    {q.options.map((opt, optIdx) => (
                      <div
                        key={optIdx}
                        className={`p-3 text-sm rounded-lg border ${
                          optIdx === q.correctIndex
                            ? "bg-green-500/10 border-green-500/20 text-green-500 dark:text-green-400"
                            : optIdx === userAnswer && !isCorrect
                              ? "bg-destructive/10 border-destructive/20 text-destructive dark:text-red-400"
                              : "bg-muted/30 border-transparent text-muted-foreground"
                        }`}
                      >
                        {opt}
                      </div>
                    ))}
                  </div>
                  <div className="ml-8 p-3 bg-muted/50 rounded-lg text-sm border">
                    <span className="font-semibold block mb-1">Explanation:</span>
                    <span className="text-muted-foreground">{q.explanation}</span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    );
  }

  if (quiz) {
    const answeredCount = Object.keys(answers).length;
    const progress = (answeredCount / quiz.questions.length) * 100;
    const isComplete = answeredCount === quiz.questions.length;

    return (
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="sticky top-0 z-10 bg-background pt-2 pb-6 border-b">
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-bold text-xl capitalize">Adaptive — {quiz.difficulty} Quiz</h2>
            <span className="text-sm text-muted-foreground font-medium">
              {answeredCount} of {quiz.questions.length} answered
            </span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        <div className="space-y-8">
          {quiz.questions.map((q, i) => (
            <Card key={q.id}>
              <CardHeader>
                <Badge variant="secondary" className="w-fit mb-2 text-xs">{q.concept}</Badge>
                <CardTitle className="text-lg leading-snug">{i + 1}. {q.question}</CardTitle>
              </CardHeader>
              <CardContent>
                <RadioGroup
                  value={answers[q.id]?.toString()}
                  onValueChange={(val) => setAnswers((prev) => ({ ...prev, [q.id]: parseInt(val) }))}
                  className="space-y-3"
                >
                  {q.options.map((opt, optIdx) => (
                    <div key={optIdx} className="flex items-center space-x-3">
                      <RadioGroupItem value={optIdx.toString()} id={`q-${q.id}-opt-${optIdx}`} />
                      <Label htmlFor={`q-${q.id}-opt-${optIdx}`} className="text-sm font-normal cursor-pointer leading-normal">
                        {opt}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="flex justify-end pt-4 pb-8 border-t">
          <Button
            size="lg"
            onClick={handleSubmit}
            disabled={!isComplete || submitMutation.isPending}
            className="w-full md:w-auto"
          >
            {submitMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Submit Quiz
          </Button>
        </div>
      </div>
    );
  }

  return null;
}
