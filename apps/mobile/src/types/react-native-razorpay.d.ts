declare module 'react-native-razorpay' {
  export interface RazorpayCheckoutOptions {
    key: string;
    amount: string;
    currency: string;
    order_id: string;
    name: string;
    description?: string;
    theme?: { color: string };
    retry?: { enabled: boolean; max_count?: number };
  }

  export interface RazorpayCheckoutSuccess {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }

  const RazorpayCheckout: {
    open(options: RazorpayCheckoutOptions): Promise<RazorpayCheckoutSuccess>;
  };
  export default RazorpayCheckout;
}
