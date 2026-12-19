import { z } from 'zod';

export const mobileLoginSchema = z.object({
  countryCode: z.string().min(2).default('+91'),
  mobile: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number'),
});

export const emailLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name'),
  email: z.string().trim().email('Enter a valid email address'),
  mobile: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const otpSchema = z.object({
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
});

export const resetPasswordSchema = z
  .object({
    password: z.string().min(6, 'New password must be at least 6 characters'),
    confirmPassword: z.string().min(6, 'Please confirm your password'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

export const addressSchema = z.object({
  label: z.enum(['Home', 'Work', 'Other']),
  line1: z.string().trim().min(5, 'Enter house / flat / street address'),
  landmark: z.string().trim().optional(),
  apartmentGate: z.string().trim().optional(),
  locality: z.string().trim().min(2, 'Enter locality or area'),
  city: z.string().trim().min(2, 'Enter city'),
  district: z.string().trim().min(2, 'Enter district').default('Gwalior'),
  state: z.string().trim().min(2, 'Enter state').default('Madhya Pradesh'),
  pinCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter a valid 6-digit PIN code'),
  instructions: z.string().trim().max(180).optional(),
});

export const pinCodeSchema = z.object({
  pinCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'PIN code must be 6 digits'),
});

export const couponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'Enter a valid coupon code')
    .max(24, 'Coupon code is too long')
    .transform((v) => v.toUpperCase()),
});

export const reviewSchema = z.object({
  foodRating: z.number().min(1).max(5),
  restaurantRating: z.number().min(1).max(5),
  deliveryRating: z.number().min(1).max(5),
  comment: z.string().trim().min(4, 'Share a few words about your order').max(500),
});

export const supportTicketSchema = z.object({
  category: z.enum(['MISSING_ITEM', 'LATE_DELIVERY', 'PAYMENT', 'QUALITY', 'GENERAL']),
  subject: z.string().trim().min(5, 'Enter a short summary of your issue'),
  message: z.string().trim().min(10, 'Describe your issue so we can resolve it quickly'),
  orderId: z.string().optional(),
});
