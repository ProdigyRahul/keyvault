"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { Bug, Lightbulb, Loader2, CheckCircle } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ImageUpload } from "./image-upload";

const feedbackSchema = z.object({
  type: z.enum(["BUG", "FEATURE"]),
  title: z.string().min(5, "Title must be at least 5 characters").max(200),
  description: z
    .string()
    .min(20, "Description must be at least 20 characters")
    .max(5000),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).optional().nullable(),
  stepsToReproduce: z.string().max(3000).optional().nullable(),
  expectedBehavior: z.string().max(2000).optional().nullable(),
  currentBehavior: z.string().max(2000).optional().nullable(),
  imageUrls: z.array(z.string().url()).max(5).default([]),
  pageUrl: z.string().max(500).optional().nullable(),
  browserInfo: z.string().max(500).optional().nullable(),
});

type FeedbackFormValues = z.input<typeof feedbackSchema>;

export function FeedbackForm() {
  const [isSubmitted, setIsSubmitted] = useState(false);

  const form = useForm<FeedbackFormValues>({
    resolver: zodResolver(feedbackSchema),
    defaultValues: {
      type: "BUG",
      title: "",
      description: "",
      priority: null,
      stepsToReproduce: null,
      expectedBehavior: null,
      currentBehavior: null,
      imageUrls: [],
      pageUrl: null,
      browserInfo: null,
    },
  });

  const feedbackType = form.watch("type");

  // Capture browser info and page URL on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const browserInfo = `${navigator.userAgent}`;
      form.setValue("browserInfo", browserInfo);

      // Get referrer if available
      const referrer = document.referrer;
      if (referrer && referrer.includes(window.location.origin)) {
        form.setValue("pageUrl", referrer);
      }
    }
  }, [form]);

  const submitMutation = useMutation({
    mutationFn: async (values: FeedbackFormValues) => {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || "Failed to submit feedback");
      }

      return res.json();
    },
    onSuccess: (data) => {
      setIsSubmitted(true);
      toast.success(data.message);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  const onSubmit = (values: FeedbackFormValues) => {
    submitMutation.mutate(values);
  };

  const handleSubmitAnother = () => {
    setIsSubmitted(false);
    form.reset();
  };

  if (isSubmitted) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 text-center">
          <CheckCircle className="h-16 w-16 text-green-500 mb-4" />
          <h3 className="text-xl font-semibold mb-2">Thank you!</h3>
          <p className="text-muted-foreground mb-6 max-w-md">
            Your {feedbackType === "BUG" ? "bug report" : "feature request"} has
            been submitted successfully. We appreciate your feedback!
          </p>
          <Button onClick={handleSubmitAnother} variant="outline">
            Submit Another
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
        {/* Type Selection */}
        <FormField
          control={form.control}
          name="type"
          render={({ field }) => (
            <FormItem>
              <FormLabel>What would you like to submit?</FormLabel>
              <FormControl>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => field.onChange("BUG")}
                    className={cn(
                      "flex flex-col items-center gap-3 p-4 rounded-lg border-2 transition-all",
                      field.value === "BUG"
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-primary/50"
                    )}
                  >
                    <Bug
                      className={cn(
                        "h-8 w-8",
                        field.value === "BUG"
                          ? "text-primary"
                          : "text-muted-foreground"
                      )}
                    />
                    <div>
                      <p className="font-medium">Bug Report</p>
                      <p className="text-xs text-muted-foreground">
                        Something isn&apos;t working
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => field.onChange("FEATURE")}
                    className={cn(
                      "flex flex-col items-center gap-3 p-4 rounded-lg border-2 transition-all",
                      field.value === "FEATURE"
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-primary/50"
                    )}
                  >
                    <Lightbulb
                      className={cn(
                        "h-8 w-8",
                        field.value === "FEATURE"
                          ? "text-primary"
                          : "text-muted-foreground"
                      )}
                    />
                    <div>
                      <p className="font-medium">Feature Request</p>
                      <p className="text-xs text-muted-foreground">
                        Suggest an improvement
                      </p>
                    </div>
                  </button>
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Title */}
        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                {feedbackType === "BUG" ? "Bug Title" : "Feature Title"}
              </FormLabel>
              <FormControl>
                <Input
                  placeholder={
                    feedbackType === "BUG"
                      ? "Brief description of the issue"
                      : "What feature would you like?"
                  }
                  {...field}
                  disabled={submitMutation.isPending}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Description */}
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Description</FormLabel>
              <FormControl>
                <Textarea
                  placeholder={
                    feedbackType === "BUG"
                      ? "Please describe the issue in detail..."
                      : "Please describe the feature and how it would help you..."
                  }
                  className="min-h-[120px] resize-y"
                  {...field}
                  disabled={submitMutation.isPending}
                />
              </FormControl>
              <FormDescription>
                {feedbackType === "BUG"
                  ? "The more details you provide, the faster we can fix it."
                  : "Help us understand your use case and why this feature would be valuable."}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Bug-specific fields */}
        {feedbackType === "BUG" && (
          <>
            {/* Priority */}
            <FormField
              control={form.control}
              name="priority"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Priority</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    defaultValue={field.value || undefined}
                    disabled={submitMutation.isPending}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select priority level" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="LOW">
                        Low - Minor inconvenience
                      </SelectItem>
                      <SelectItem value="MEDIUM">
                        Medium - Affects workflow
                      </SelectItem>
                      <SelectItem value="HIGH">
                        High - Major functionality broken
                      </SelectItem>
                      <SelectItem value="CRITICAL">
                        Critical - Cannot use the app
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Steps to Reproduce */}
            <FormField
              control={form.control}
              name="stepsToReproduce"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Steps to Reproduce (Optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="1. Go to...&#10;2. Click on...&#10;3. See error"
                      className="min-h-[100px] resize-y"
                      {...field}
                      value={field.value || ""}
                      disabled={submitMutation.isPending}
                    />
                  </FormControl>
                  <FormDescription>
                    Help us reproduce the issue by listing the steps.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Expected vs Current Behavior */}
            <div className="grid gap-6 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="expectedBehavior"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Expected Behavior (Optional)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="What should happen?"
                        className="min-h-[80px] resize-y"
                        {...field}
                        value={field.value || ""}
                        disabled={submitMutation.isPending}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="currentBehavior"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Current Behavior (Optional)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="What actually happens?"
                        className="min-h-[80px] resize-y"
                        {...field}
                        value={field.value || ""}
                        disabled={submitMutation.isPending}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </>
        )}

        {/* Image Upload */}
        <FormField
          control={form.control}
          name="imageUrls"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Screenshots (Optional)</FormLabel>
              <FormControl>
                <ImageUpload
                  value={field.value || []}
                  onChange={field.onChange}
                  maxImages={5}
                  disabled={submitMutation.isPending}
                />
              </FormControl>
              <FormDescription>
                Add screenshots to help illustrate the{" "}
                {feedbackType === "BUG" ? "issue" : "feature"}.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Submit Button */}
        <div className="flex justify-end pt-4">
          <Button
            type="submit"
            disabled={submitMutation.isPending}
            className="min-w-[140px]"
          >
            {submitMutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Submitting...
              </>
            ) : (
              <>Submit {feedbackType === "BUG" ? "Bug Report" : "Feature"}</>
            )}
          </Button>
        </div>
      </form>
    </Form>
  );
}
