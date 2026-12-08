# Final Permission Matrix

Database values: `OWNER` and `CASHIER`.
Application terminology: Owner/Manager and Staff/Cashier.

Legend:
- **Allowed**
- **Read only**
- **Prohibited**
- **Backend must enforce**

| Action | Owner/Manager (`OWNER`) | Staff/Cashier (`CASHIER`) | Enforcement |
|---|---|---|---|
| Login/profile | Allowed | Allowed | login/session |
| View inventory | Allowed | Allowed | route decorator |
| View low/out-of-stock alerts | Allowed | Allowed | route decorator |
| View expiry alerts | Allowed | Allowed | route decorator |
| Create stock requirement | Prohibited | Allowed | Staff route |
| View own requirement history | Read only own | Allowed own | query filter and route |
| View all requirement history | Allowed | Prohibited | Owner route |
| Approve requirement | Allowed | Prohibited | OWNER decorator |
| Reject requirement | Allowed | Prohibited | OWNER decorator |
| Modify approved requirement quantity | Allowed | Prohibited | OWNER decorator |
| Create supplier purchase order | Allowed | Prohibited | OWNER decorator |
| Edit supplier purchase order | Allowed | Prohibited | OWNER decorator |
| Select supplier | Allowed | Prohibited | Owner-only order form |
| Create supplier record | Allowed | Prohibited | existing supplier routes |
| Receive against purchase order | Prohibited | Allowed | Staff route |
| Record delivered/accepted/damaged/rejected quantities | Prohibited | Allowed | Staff route |
| Submit goods receiving report | Prohibited | Allowed | Staff route |
| Immediately add accepted quantity | Execution occurs automatically; no direct manual action | Allowed through report submission | transaction only |
| Directly modify `Product.current_stock` | Prohibited | Prohibited | no stock route |
| Manually create active inventory batch | Prohibited | Prohibited | batches created by services |
| Review receiving report | Allowed | Prohibited as approver | Owner-only review route |
| Approve receiving report | Allowed | Prohibited | OWNER decorator |
| Return report for correction | Allowed | Prohibited | OWNER decorator |
| Submit receiving correction | Allowed/Staff as report owner based policy | Allowed only when authorized | explicit correction policy |
| Create correction stock movement | System transaction | System transaction | no direct role |
| Record supplier payment | Allowed | Prohibited | OWNER decorator |
| View payment history | Allowed | Read only for own submitted procurement if approved | Owner route/data policy |
| View supplier balance | Allowed | Prohibited | OWNER-only financial route |
| Register product | Allowed read only? | Allowed | revised Staff route |
| Edit/delete product | Resolve in implementation | Resolve in implementation | owner decision not yet finalized |
| Create/manage categories | Allowed read only or shared | Allowed | revised Staff route |
| Scan barcode | Read only/not operational | Allowed POS/receiving | Staff route |
| Billing/POS | Prohibited | Allowed | CASHIER decorator |
| Checkout | Prohibited | Allowed | CASHIER decorator |
| Sales list | All records | Own records | role-filtered query |
| Process return | Prohibited | Allowed | CASHIER decorator |
| View stock movements | Allowed all | Own activity/receiving or read-only inventory | role and data filter |
| View Staff activity | Allowed all | Own activity only if enabled | Owner route/filter |
| Manage Staff accounts | Allowed | Prohibited | OWNER decorator |
| Manage expenses | Allowed | Prohibited | OWNER decorator |
| Reports/analytics | Allowed | Prohibited unless product/receiving operational report is approved | OWNER decorator |
| Notifications | Allowed | Allowed relevant alerts | shared |

## Prohibited actions

Staff/Cashier must not:
- create or approve purchase orders;
- bypass goods receiving report submission;
- directly add/remove inventory;
- approve/reject their own receiving report;
- alter a historical or submitted report without creating a correction;
- record supplier payments;
- view other Staff's complete activity;
- approve another Staff's requirement;
- access Owner supplier financial pages.

Owner/Manager must not:
- bypass POS role restrictions;
- perform Staff stock requirement submission as if it were a Staff operation;
- receive goods on Staff behalf without a staff receiving report, unless explicitly changed by policy;
- change inventory again during receiving report review;
- add supplier payment outside the payment model.

## UI removal

- Remove **System Audit Trail** as general navigation.
- Replace with **Staff Activity** for Owner.
- Optional **My Activity** for Staff.
- Do not expose supplier payment controls to Staff.
- Do not expose purchase order creation to Staff.
