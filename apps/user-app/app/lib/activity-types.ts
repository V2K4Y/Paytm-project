export type ActivityItem = {
  id: string;
  kind: "sent" | "received" | "deposit";
  title: string;
  subtitle: string;
  amount: number;
  direction: "credit" | "debit";
  status: string | null;
  time: string;
};
