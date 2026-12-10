export type ActivityItem = {
  id: string;
  kind: "sent" | "received" | "deposit" | "hold";
  title: string;
  subtitle: string;
  amount: number;
  direction: "credit" | "debit" | "hold";
  status: string | null;
  time: string;
  href: string;
};
