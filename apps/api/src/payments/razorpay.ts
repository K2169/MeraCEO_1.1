import { createHmac, timingSafeEqual } from 'node:crypto';

export type RazorpayOrder = { id: string; amount: number; currency: string; status: string };
export type RazorpayPayment = { id: string; order_id: string; amount: number; currency: string; status: string; captured: boolean };
type RazorpayOrderPayments = { items: RazorpayPayment[] };

export interface RazorpayGateway {
  createOrder(input: { amountPaise: number; receipt: string }): Promise<RazorpayOrder>;
  verifyCheckoutSignature(orderId: string, paymentId: string, signature: string): boolean;
  getPayment(paymentId: string): Promise<RazorpayPayment>;
  getCapturedPaymentForOrder(orderId: string): Promise<RazorpayPayment | null>;
}

export class RazorpayTestClient implements RazorpayGateway {
  constructor(private readonly keyId: string, private readonly keySecret: string) {}

  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    const authorization = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
    const response = await fetch(`https://api.razorpay.com/v1${path}`, {
      ...init,
      headers: { authorization: `Basic ${authorization}`, 'content-type': 'application/json', ...init?.headers },
    });
    if (!response.ok) throw new Error(`razorpay_api_${response.status}`);
    return await response.json() as T;
  }

  createOrder(input: { amountPaise: number; receipt: string }): Promise<RazorpayOrder> {
    return this.call<RazorpayOrder>('/orders', {
      method: 'POST',
      body: JSON.stringify({ amount: input.amountPaise, currency: 'INR', receipt: input.receipt, notes: { product: 'MeraCEO staging consultation test' } }),
    });
  }

  verifyCheckoutSignature(orderId: string, paymentId: string, signature: string): boolean {
    const expected = createHmac('sha256', this.keySecret).update(`${orderId}|${paymentId}`).digest();
    let supplied: Buffer;
    try { supplied = Buffer.from(signature, 'hex'); } catch { return false; }
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
  }

  getPayment(paymentId: string): Promise<RazorpayPayment> {
    return this.call<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}`);
  }

  async getCapturedPaymentForOrder(orderId: string): Promise<RazorpayPayment | null> {
    const result = await this.call<RazorpayOrderPayments>(`/orders/${encodeURIComponent(orderId)}/payments`);
    return result.items.find((payment) => payment.order_id === orderId && payment.status === 'captured' && payment.captured) ?? null;
  }
}
