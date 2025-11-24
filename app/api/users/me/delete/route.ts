/**
 * Delete Account API
 * DELETE /api/users/me/delete
 *
 * Performs a soft delete of the user account and hard deletes all owned organizations.
 * This cascades to delete all projects, secrets, environments, invitations, etc.
 */

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { z } from "zod";

const deleteAccountSchema = z.object({
  confirmation: z.literal("DELETE", {
    message: "You must type DELETE to confirm",
  }),
});

export async function DELETE(request: NextRequest) {
  try {
    // Verify the user is authenticated
    const session = await auth.api.getSession({ headers: request.headers });

    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;

    // Parse and validate request body
    const body = await request.json();
    const validation = deleteAccountSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: validation.error.issues[0].message },
        { status: 400 }
      );
    }

    // Verify user exists and is not already deleted
    const user = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      include: {
        ownedOrganizations: {
          select: { id: true },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { error: "User not found or already deleted" },
        { status: 404 }
      );
    }

    // Perform deletion in a transaction
    await prisma.$transaction(async (tx) => {
      // 1. Hard delete all owned organizations
      // The schema has onDelete: Cascade on most relations, so this will cascade:
      // - OrganizationMembers
      // - UserVaultKeys
      // - Projects (which cascades to Environments, Secrets, ProjectMembers, UserProjectKeys, ProjectKeyShares)
      // - Invitations
      // - OrgKeyShares
      // - AuditLogs
      for (const org of user.ownedOrganizations) {
        await tx.organization.delete({
          where: { id: org.id },
        });
      }

      // 2. Soft delete memberships in other organizations (where user is not owner)
      await tx.organizationMember.updateMany({
        where: {
          userId,
          deletedAt: null,
        },
        data: {
          deletedAt: new Date(),
          deletedById: userId, // Self-deleted
        },
      });

      // 3. Soft delete user vault keys (for orgs they were members of)
      await tx.userVaultKey.updateMany({
        where: {
          userId,
          deletedAt: null,
        },
        data: {
          deletedAt: new Date(),
        },
      });

      // 4. Soft delete user project keys
      await tx.userProjectKey.updateMany({
        where: {
          userId,
          deletedAt: null,
        },
        data: {
          deletedAt: new Date(),
        },
      });

      // 5. Delete user's keypair (hard delete - no sensitive data after user is gone)
      await tx.userKeyPair.deleteMany({
        where: { userId },
      });

      // 6. Delete all sessions (forces logout)
      await tx.session.deleteMany({
        where: { userId },
      });

      // 7. Delete all accounts (OAuth + credential accounts)
      await tx.account.deleteMany({
        where: { userId },
      });

      // 8. Delete billing events (audit trail for deleted user is not needed)
      await tx.billingEvent.deleteMany({
        where: { userId },
      });

      // 9. Finally, soft delete the user
      await tx.user.update({
        where: { id: userId },
        data: {
          deletedAt: new Date(),
          // Clear sensitive fields
          email: `deleted-${userId}@deleted.keyvault.local`,
          name: "Deleted User",
          image: null,
          wrappedVaultKey: null,
          wrappedKeyIV: null,
          kdfSalt: null,
          recoveryKeyHash: null,
          wrappedVaultKeyByRecovery: null,
          wrappedKeyIVByRecovery: null,
          // Clear billing info
          dodoCustomerId: null,
          subscriptionId: null,
          subscriptionStatus: null,
        },
      });
    });

    return NextResponse.json({
      success: true,
      message: "Account deleted successfully",
    });
  } catch (error) {
    console.error("Delete account error:", error);
    return NextResponse.json(
      { error: "Failed to delete account" },
      { status: 500 }
    );
  }
}
