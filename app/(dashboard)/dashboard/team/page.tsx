"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Users } from "lucide-react";

export default function TeamPage() {
  return (
    <div className="container mx-auto py-8 px-4">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold">Team</h1>
          <p className="text-muted-foreground mt-1">
            Manage your team members and their access
          </p>
        </div>
      </div>

      <Card className="max-w-2xl mx-auto mt-12">
        <CardHeader className="text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
            <Users className="h-6 w-6 text-primary" />
          </div>
          <CardTitle>Team Management Coming Soon</CardTitle>
          <CardDescription>
            Invite team members, manage permissions, and collaborate on projects
          </CardDescription>
        </CardHeader>
        <CardContent className="text-center text-muted-foreground">
          <p className="text-sm">
            This feature is currently under development. You'll be able to:
          </p>
          <ul className="mt-4 space-y-2 text-sm text-left max-w-md mx-auto">
            <li className="flex items-start gap-2">
              <span className="text-primary">•</span>
              <span>Invite team members to your organization</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-primary">•</span>
              <span>Assign roles and permissions per project</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-primary">•</span>
              <span>Track team activity and secret access</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-primary">•</span>
              <span>Set up approval workflows for sensitive secrets</span>
            </li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
