import { z } from "zod";
const name = z.string().trim().min(1).max(100);
const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z.string().min(12).max(128);
export const register = z.strictObject({ name, email, password });
export const login = z.strictObject({
  email,
  password: z.string().min(1).max(128),
});
export const profile = z.strictObject({ name });
export const changePassword = z.strictObject({
  currentPassword: z.string().min(1).max(128),
  newPassword: password,
});
export const publicFields = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
};
