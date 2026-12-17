import { z } from 'zod';

export const ORDER_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'PARTIALLY_FULFILLED',
  'FULFILLED',
  'CANCELLED',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const VENDOR_ORDER_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'PACKED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
] as const;

export type VendorOrderStatus = (typeof VENDOR_ORDER_STATUSES)[number];

export const AddCartItemSchema = z.object({
  variantId: z.string().min(1, 'Variant ID is required'),
  quantity: z.number().int().min(1, 'Quantity must be at least 1').max(99),
});

export type AddCartItemInput = z.infer<typeof AddCartItemSchema>;

export const UpdateCartItemSchema = z.object({
  quantity: z.number().int().min(1, 'Quantity must be at least 1').max(99),
});

export type UpdateCartItemInput = z.infer<typeof UpdateCartItemSchema>;

export const ShippingAddressSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  line1: z.string().trim().min(3).max(200),
  city: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(2).max(30),
  country: z.string().trim().min(2).max(80),
});

export type ShippingAddress = z.infer<typeof ShippingAddressSchema>;

export const CheckoutSchema = z.object({
  shippingAddress: ShippingAddressSchema,
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export type CheckoutInput = z.infer<typeof CheckoutSchema>;

export const UpdateVendorOrderStatusSchema = z.object({
  status: z.enum(['CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED']),
});

export type UpdateVendorOrderStatusInput = z.infer<typeof UpdateVendorOrderStatusSchema>;

export const CartItemSchema = z.object({
  id: z.string(),
  variantId: z.string(),
  productId: z.string(),
  productTitle: z.string(),
  productSlug: z.string(),
  variantTitle: z.string(),
  sku: z.string(),
  sellerId: z.string(),
  sellerStoreName: z.string(),
  unitPriceCents: z.number().int(),
  quantity: z.number().int(),
  lineTotalCents: z.number().int(),
  availableStock: z.number().int(),
});

export type CartItem = z.infer<typeof CartItemSchema>;

export const CartSchema = z.object({
  id: z.string(),
  userId: z.string(),
  items: z.array(CartItemSchema),
  subtotalCents: z.number().int(),
  totalItems: z.number().int(),
});

export type Cart = z.infer<typeof CartSchema>;

export const OrderItemSchema = z.object({
  id: z.string(),
  variantId: z.string(),
  sku: z.string(),
  productTitle: z.string(),
  variantTitle: z.string(),
  unitPriceCents: z.number().int(),
  quantity: z.number().int(),
  lineTotalCents: z.number().int(),
});

export type OrderItem = z.infer<typeof OrderItemSchema>;

export const VendorOrderSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  sellerId: z.string(),
  sellerStoreName: z.string(),
  status: z.enum(VENDOR_ORDER_STATUSES),
  subtotalCents: z.number().int(),
  items: z.array(OrderItemSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type VendorOrder = z.infer<typeof VendorOrderSchema>;

export const OrderDetailSchema = z.object({
  id: z.string(),
  buyerId: z.string(),
  status: z.enum(ORDER_STATUSES),
  totalCents: z.number().int(),
  shippingAddress: ShippingAddressSchema,
  vendorOrders: z.array(VendorOrderSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type OrderDetail = z.infer<typeof OrderDetailSchema>;
