import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { api, formatNaira } from "@/lib/api";
import { EmptyState, ErrorNote, Field, Spinner } from "@/components/ui";
import RequireAuth from "@/components/RequireAuth";

export default function Checkout() {
  return (
    <RequireAuth>
      <CheckoutContent />
    </RequireAuth>
  );
}

function CheckoutContent() {
  const router = useRouter();
  const [items, setItems] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [addressId, setAddressId] = useState("");
  const [promotionCode, setPromotionCode] = useState("");
  const [shippingCost, setShippingCost] = useState("0");
  const [taxAmount, setTaxAmount] = useState("0");
  const [error, setError] = useState("");
  const [placing, setPlacing] = useState(false);
  const [promoResult, setPromoResult] = useState(null);
  const [promoError, setPromoError] = useState("");

  useEffect(() => {
    Promise.all([
      api("/api/cart"),
      api("/api/addresses"),
    ])
      .then(([cartBody, addressBody]: any[]) => {
        const cartItems = cartBody?.data?.items ?? [];
        setItems(cartItems);
        const list = addressBody?.data ?? [];
        setAddresses(list);
        const preferred = list.find((entry: any) => entry.isDefaultShipping) ?? list[0];
        if (preferred) setAddressId(preferred.id);
      })
      .catch((err: any) => setError(err.message));
  }, []);

  if (items === null) {
    return <main className="container section"><Spinner /></main>;
  }
  if (items.length === 0) {
    return (
      <main className="container section narrow">
        <EmptyState
          title="Nothing to check out"
          hint="Your cart is empty."
          action={<Link className="button primary" href="/products">Shop products</Link>}
        />
      </main>
    );
  }

  const subtotal = items.reduce((sum: number, item: any) => sum + Number(item.price) * item.quantity, 0);
  const promoDiscount = promoResult
    ? Math.min(Number(promoResult.discount), subtotal)
    : 0;
  const total = Math.max(subtotal - promoDiscount + Number(shippingCost || 0) + Number(taxAmount || 0), 0);

  const applyPromo = async () => {
    setPromoError(""); setPromoResult(null);
    const code = promotionCode.trim();
    if (!code) return;
    try {
      const body = await api("/api/pricing/promotions/validate", {
        method: "POST",
        body: { code, amount: subtotal },
      });
      setPromoResult(body?.data ?? null);
    } catch (err: any) {
      setPromoError(err.message);
    }
  };

  const placeOrder = async (event: any) => {
    event.preventDefault();
    setError("");
    if (!addressId) {
      setError("Select a delivery address to continue.");
      return;
    }
    setPlacing(true);
    try {
      const orderBody = await api("/api/orders", {
        method: "POST",
        body: {
          addressId,
          promotionCode: promotionCode || undefined,
          shippingCost: Number(shippingCost || 0),
          taxAmount: Number(taxAmount || 0),
        },
      });
      const orderId = orderBody?.data?.order?.id ?? orderBody?.data?.id;
      const paymentBody = await api("/api/payments/initialize", {
        method: "POST",
        body: { orderId },
      });
      const authorizationUrl = paymentBody?.data?.authorizationUrl;
      if (authorizationUrl) {
        window.location.href = authorizationUrl;
        return;
      }
      router.push(`/payment-result?orderId=${orderId}`);
    } catch (err: any) {
      setError(err.message);
      setPlacing(false);
    }
  };

  return (
    <main className="container section narrow">
      <h1>Checkout</h1>
      <ErrorNote error={error} />

      <form onSubmit={placeOrder} className="panel">
        <h2>Delivery address</h2>
        {addresses.length === 0 ? (
          <p className="muted">
            You have no saved addresses. <Link href="/account/addresses">Add one first</Link>.
          </p>
        ) : (
          <div className="address-options">
            {addresses.map((address: any) => (
              <label key={address.id} className={`address-option ${addressId === address.id ? "selected" : ""}`}>
                <input
                  type="radio"
                  name="address"
                  checked={addressId === address.id}
                  onChange={() => setAddressId(address.id)}
                />
                <span>
                  <strong>{address.fullName}</strong> · {address.phone}
                  <br />
                  {address.street}, {address.city}, {address.state} {address.postalCode}, {address.country}
                </span>
              </label>
            ))}
          </div>
        )}
        <Link href="/account/addresses" className="linklike">Manage addresses</Link>

        <h2>Order summary</h2>
        <table className="cart-table">
          <tbody>
            {items.map((item: any) => (
              <tr key={item.id ?? item.productId}>
                <td>{item.name} × {item.quantity}</td>
                <td>{formatNaira(Number(item.price) * item.quantity)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="field-row">
          <Field label="Promotion code">
            <input
              value={promotionCode}
              onChange={(event) => { setPromotionCode(event.target.value); setPromoResult(null); setPromoError(""); }}
              placeholder="Optional"
            />
          </Field>
          <div className="field">
            <span>&nbsp;</span>
            <button type="button" className="button secondary" onClick={applyPromo}>Apply code</button>
          </div>
          <Field label="Shipping cost (₦)">
            <input type="number" min="0" step="0.01" value={shippingCost} onChange={(event) => setShippingCost(event.target.value)} />
          </Field>
          <Field label="Tax (₦)">
            <input type="number" min="0" step="0.01" value={taxAmount} onChange={(event) => setTaxAmount(event.target.value)} />
          </Field>
        </div>

        {promoError && <p className="error-note">{promoError}</p>}
        {promoResult && (
          <p className="success-note">
            Code {promoResult.code} applied — you save {formatNaira(promoResult.discount)}.
          </p>
        )}

        <p className="checkout-total">
          Total due <strong>{formatNaira(total)}</strong>
        </p>

        <button className="button primary wide" type="submit" disabled={placing}>
          {placing ? "Creating your order..." : "Pay now with Paystack"}
        </button>
        <p className="muted">You will be redirected to Paystack to complete payment securely.</p>
      </form>
    </main>
  );
}
