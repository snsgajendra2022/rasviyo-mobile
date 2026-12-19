import {
  addressSchema,
  couponSchema,
  emailLoginSchema,
  mobileLoginSchema,
  otpSchema,
  pinCodeSchema,
  registerSchema,
  reviewSchema,
  supportTicketSchema,
} from '@/validation/schemas';

describe('Zod Validation Schemas', () => {
  it('validates Indian 10-digit mobile numbers and rejects invalid formats', () => {
    expect(mobileLoginSchema.safeParse({ countryCode: '+91', mobile: '9876543210' }).success).toBe(true);
    expect(mobileLoginSchema.safeParse({ countryCode: '+91', mobile: '12345' }).success).toBe(false);
    expect(mobileLoginSchema.safeParse({ countryCode: '+91', mobile: '0123456789' }).success).toBe(false);
  });

  it('validates email login, registration, OTP, and PIN codes', () => {
    expect(emailLoginSchema.safeParse({ email: 'aarav@rasviyo.in', password: 'Password1' }).success).toBe(true);
    expect(emailLoginSchema.safeParse({ email: 'bad', password: '123' }).success).toBe(false);
    expect(otpSchema.safeParse({ otp: '123456' }).success).toBe(true);
    expect(otpSchema.safeParse({ otp: '12a456' }).success).toBe(false);
    expect(pinCodeSchema.safeParse({ pinCode: '474011' }).success).toBe(true);
    expect(pinCodeSchema.safeParse({ pinCode: '4740' }).success).toBe(false);
    expect(
      registerSchema.safeParse({
        name: 'Aarav Sharma',
        email: 'aarav@rasviyo.in',
        mobile: '9876543210',
        password: 'Password@1',
      }).success
    ).toBe(true);
  });

  it('validates addresses, coupons, reviews, and support tickets', () => {
    expect(
      addressSchema.safeParse({
        label: 'Home',
        line1: '42 Patel Nagar, City Centre',
        locality: 'City Centre',
        city: 'Gwalior',
        pinCode: '474011',
      }).success
    ).toBe(true);

    const parsedCoupon = couponSchema.parse({ code: '  rasviyo50 ' });
    expect(parsedCoupon.code).toBe('RASVIYO50');

    expect(
      reviewSchema.safeParse({
        foodRating: 5,
        restaurantRating: 5,
        deliveryRating: 4,
        comment: 'Hot and delicious meal!',
      }).success
    ).toBe(true);

    expect(
      supportTicketSchema.safeParse({
        category: 'PAYMENT',
        subject: 'Refund inquiry',
        message: 'Checking refund credit timeline for order RSV-2026-7611.',
      }).success
    ).toBe(true);
  });
});
