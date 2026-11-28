import { Router } from "express";
import { profile, changePassword, publicFields } from "./schema.js";
import { hashPassword, matches } from "../auth/credentials.js";
import { validate, ok, unauthorized } from "../../http.js";
export function userRoutes(db, authenticate) {
  const router = Router();
  router.get("/me", authenticate, (req, res) => ok(res, req.user));
  router.patch("/me", authenticate, validate(profile), async (req, res) =>
    ok(
      res,
      await db.user.update({
        where: { id: req.user.id },
        data: { name: req.body.name },
        select: publicFields,
      }),
    ),
  );
  router.patch(
    "/me/password",
    authenticate,
    validate(changePassword),
    async (req, res) => {
      const user = await db.user.findUnique({
        where: { id: req.user.id },
        select: { passwordHash: true },
      });
      if (
        !user ||
        !(await matches(req.body.currentPassword, user.passwordHash))
      )
        throw unauthorized();
      const passwordHash = await hashPassword(req.body.newPassword);
      await db.$transaction(async (tx) => {
        const changed = await tx.user.updateMany({
          where: {
            id: req.user.id,
            passwordHash: user.passwordHash,
            isActive: true,
          },
          data: { passwordHash },
        });
        if (!changed.count) throw unauthorized();
        await tx.session.deleteMany({ where: { userId: req.user.id } });
      });
      ok(res, null, "Password changed. Sign in again.");
    },
  );
  return router;
}
