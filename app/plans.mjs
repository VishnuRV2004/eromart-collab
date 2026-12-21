export const subscriptionPlans = Object.freeze([
  Object.freeze({id:'quick-bill', name:'Quick bill', status:'available', tagline:'Less tapping. More selling.', description:'The essentials for a fast, everyday checkout.', modules:Object.freeze(['Overview','Register','Receipts','Reports','Customers','Stock','Purchases','Menu','ReceiptPrinting','Settings'])}),
  Object.freeze({id:'plus', name:'Plus', status:'planned', tagline:'Room to do more.', description:'A plan for your next stage. Details coming soon.', modules:Object.freeze([])}),
  Object.freeze({id:'mart', name:'Mart', status:'planned', tagline:'Built for what’s next.', description:'More possibilities for retail. Details coming soon.', modules:Object.freeze([])}),
]);

export function availablePlan(id) {
  const plan=subscriptionPlans.find(plan=>plan.id===id);
  if(!plan||plan.status!=='available')throw Error('This plan is not available yet. Choose Quick bill to get started.');
  return plan;
}
