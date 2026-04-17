import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useProcessLesson, getListLessonsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form";
import { Loader2, Youtube } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const formSchema = z.object({
  youtubeUrl: z.string().url("Must be a valid URL").includes("youtube.com", { message: "Must be a YouTube URL" }).or(z.string().url().includes("youtu.be", { message: "Must be a YouTube URL" })),
  learningGoal: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

export function LessonForm({ onSuccess }: { onSuccess: (id: string) => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const processMutation = useProcessLesson();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      youtubeUrl: "",
      learningGoal: "",
    },
  });

  function onSubmit(data: FormValues) {
    processMutation.mutate(
      { data },
      {
        onSuccess: (lesson) => {
          queryClient.invalidateQueries({ queryKey: getListLessonsQueryKey() });
          onSuccess(lesson.id);
          form.reset();
        },
        onError: (err: unknown) => {
          const apiMessage =
            (err as { response?: { data?: { message?: string } } })?.response?.data?.message
            ?? (err instanceof Error ? err.message : null);
          toast({
            title: "Error processing video",
            description: apiMessage ?? "Failed to process the video. Try a video that has captions (CC) enabled.",
            variant: "destructive",
          });
        },
      }
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="youtubeUrl"
          render={({ field }) => (
            <FormItem>
              <div className="relative">
                <Youtube className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
                <FormControl>
                  <Input 
                    placeholder="Paste YouTube URL here..." 
                    className="pl-10 h-12 text-base bg-background" 
                    disabled={processMutation.isPending}
                    {...field} 
                  />
                </FormControl>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />
        
        <FormField
          control={form.control}
          name="learningGoal"
          render={({ field }) => (
            <FormItem>
              <FormControl>
                <Input 
                  placeholder="Optional: What specific concepts are you trying to learn?" 
                  className="bg-background"
                  disabled={processMutation.isPending}
                  {...field} 
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button 
          type="submit" 
          className="w-full h-12 text-base font-medium" 
          disabled={processMutation.isPending}
        >
          {processMutation.isPending ? (
            <>
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              Processing Video... (This takes a minute)
            </>
          ) : (
            "Create Study Workspace"
          )}
        </Button>
      </form>
    </Form>
  );
}
