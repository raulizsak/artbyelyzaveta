const milestones = ["unfulfilled", "preparing", "shipped", "delivered"];

export function canSetFulfilment(current: string, next: string, paid: boolean) {
  if (current === next) return true;
  const index = milestones.indexOf(current);
  return paid && index >= 0 && milestones[index + 1] === next;
}

export function canSetOrderStatus(
  current: string,
  next: string,
  stage: string,
  paid: boolean,
) {
  if (current === next) return true;
  if (!paid || ["cancelled", "refunded", "completed"].includes(current))
    return false;
  return (
    ["confirmed", "delayed"].includes(next) ||
    (next === "completed" && stage === "delivered")
  );
}
