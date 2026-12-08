from datetime import datetime
from decimal import Decimal
from random import randint

from sqlalchemy import and_, or_

from app.models import (
    db,
    AuditLog,
    Purchase,
    StockRequirement,
    SupplierInvoice,
    SupplierPayment,
)


class ProcurementService:
    @staticmethod
    def next_number(prefix, model, field):
        for _ in range(50):
            number = f"{prefix}-{datetime.utcnow().strftime('%Y%m%d')}-{randint(1000, 9999)}"
            if not model.query.filter(getattr(model, field) == number).first():
                return number
        raise RuntimeError("Unable to generate a unique procurement number")

    @staticmethod
    def log(user_id, action, module, details):
        db.session.add(AuditLog(
            user_id=user_id,
            action=action,
            module=module,
            details=details
        ))

    @staticmethod
    def payment_status(payable, paid):
        payable = Decimal(str(payable or 0))
        paid = Decimal(str(paid or 0))
        if paid <= 0:
            return 'UNPAID'
        if paid >= payable:
            return 'PAID'
        return 'PARTIALLY PAID'

    @staticmethod
    def supplier_payment_overview():
        purchases = Purchase.query.order_by(Purchase.purchase_date.desc(), Purchase.id.desc()).all()
        payments = SupplierPayment.query.order_by(
            SupplierPayment.payment_date.desc(),
            SupplierPayment.id.desc()
        ).all()
        standalone_invoices = SupplierInvoice.query.filter(
            SupplierInvoice.purchase_id.is_(None)
        ).order_by(SupplierInvoice.invoice_date.desc(), SupplierInvoice.id.desc()).all()

        paid_by_purchase = {}
        paid_by_invoice = {}
        for payment in payments:
            invoice = payment.invoice
            purchase_id = payment.purchase_id or (invoice.purchase_id if invoice else None)
            if purchase_id:
                paid_by_purchase[purchase_id] = (
                    paid_by_purchase.get(purchase_id, Decimal('0')) + Decimal(str(payment.amount))
                )
            elif invoice:
                paid_by_invoice[invoice.id] = (
                    paid_by_invoice.get(invoice.id, Decimal('0')) + Decimal(str(payment.amount))
                )

        purchase_rows = []
        total_payable = Decimal('0')
        total_paid = Decimal('0')
        total_outstanding = Decimal('0')
        for purchase in purchases:
            payable = Decimal(str(purchase.total_amount or 0))
            paid = paid_by_purchase.get(purchase.id, Decimal('0'))
            outstanding = max(payable - paid, Decimal('0'))
            purchase_rows.append({
                'purchase': purchase,
                'payable': payable,
                'paid': paid,
                'outstanding': outstanding,
                'status': ProcurementService.payment_status(payable, paid),
            })
            total_payable += payable
            total_paid += paid
            total_outstanding += outstanding

        invoice_rows = []
        for invoice in standalone_invoices:
            payable = Decimal(str(invoice.total_amount or 0))
            paid = paid_by_invoice.get(invoice.id, Decimal('0'))
            outstanding = max(payable - paid, Decimal('0'))
            invoice_rows.append({
                'invoice': invoice,
                'payable': payable,
                'paid': paid,
                'outstanding': outstanding,
                'status': ProcurementService.payment_status(payable, paid),
            })
            total_payable += payable
            total_paid += paid
            total_outstanding += outstanding

        return {
            'purchases': purchase_rows,
            'standalone_invoices': invoice_rows,
            'payments': payments,
            'total_payable': total_payable,
            'total_paid': total_paid,
            'total_outstanding': total_outstanding,
            'payment_count': len(payments),
        }

    @staticmethod
    def refresh_purchase_payment_status(purchase):
        payments = SupplierPayment.query.outerjoin(
            SupplierInvoice,
            SupplierPayment.supplier_invoice_id == SupplierInvoice.id
        ).filter(or_(
            SupplierPayment.purchase_id == purchase.id,
            and_(
                SupplierPayment.purchase_id.is_(None),
                SupplierInvoice.purchase_id == purchase.id
            )
        )).all()
        paid = sum((Decimal(str(payment.amount)) for payment in payments), Decimal('0'))
        purchase.payment_status = ProcurementService.payment_status(purchase.total_amount, paid)
        return paid

    @staticmethod
    def refresh_invoice_payment_status(invoice):
        paid = sum(
            (Decimal(str(payment.amount)) for payment in SupplierPayment.query.filter_by(
                supplier_invoice_id=invoice.id
            ).all()),
            Decimal('0')
        )
        invoice.status = ProcurementService.payment_status(invoice.total_amount, paid)
        return paid
