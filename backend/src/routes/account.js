import { Router } from "express";
import { getSupabaseAdminClient } from "../services/providers.js";

const router = Router();

// Delete authenticated user's account & chats (requires SUPABASE_SERVICE_ROLE_KEY)
router.delete("/account", async (req, res) => {
  const authHeader = String(req.headers.authorization || "");
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length).trim()
    : "";

  if (!token) {
    return res.status(401).json({
      error: "Missing authentication token. Please sign in again.",
      code: "UNAUTHORIZED",
    });
  }

  const supabaseAdmin = getSupabaseAdminClient();
  if (!supabaseAdmin) {
    return res.status(503).json({
      error:
        "Account deletion is not configured on the backend yet. Please add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Render environment variables.",
      code: "ADMIN_NOT_CONFIGURED",
    });
  }

  try {
    const { data: userData, error: userError } =
      await supabaseAdmin.auth.getUser(token);
    if (userError || !userData?.user?.id) {
      return res.status(401).json({
        error: "Your session has expired or is invalid. Please sign in again.",
        code: "UNAUTHORIZED",
      });
    }

    const userId = userData.user.id;

    // Delete conversations (messages cascade via foreign key constraint)
    const { error: convDeleteError } = await supabaseAdmin
      .from("conversations")
      .delete()
      .eq("user_id", userId);

    if (convDeleteError) {
      console.warn(
        "[ONE7 AI] Failed deleting conversations for user:",
        convDeleteError.message
      );
    }

    const { error: deleteUserError } =
      await supabaseAdmin.auth.admin.deleteUser(userId);
    if (deleteUserError) {
      return res.status(500).json({
        error:
          deleteUserError.message || "Failed to delete Supabase user account.",
        code: "DELETE_FAILED",
      });
    }

    return res.json({ deleted: true, userId });
  } catch (error) {
    return res.status(500).json({
      error: error?.message || "Unexpected error while deleting account.",
      code: "DELETE_FAILED",
    });
  }
});

export default router;
