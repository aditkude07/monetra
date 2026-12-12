import React, { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Modal } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { useApp } from '@/context/AppContext';
import { transactionSchema } from '@/lib/validation/schemas';
import { fromMinorUnits } from '@/lib/finance/money';
import type { CurrencyCode, Transaction, TransactionType } from '@/types/finance';
import { z } from 'zod';

type FormInput = z.input<typeof transactionSchema>;
type FormOutput = z.output<typeof transactionSchema>;

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  defaultType?: TransactionType;
  editingTransaction?: Transaction | null;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  open,
  onClose,
  defaultType = 'expense',
  editingTransaction,
}) => {
  const { db, referenceDate, addTransaction, updateTransaction } = useApp();

  const activeAccounts = useMemo(
    () => (db?.accounts ?? []).filter((a) => !a.isArchived),
    [db?.accounts]
  );
  const reportingCurrency = db?.settings.reportingCurrency ?? 'INR';

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setValue,
    formState: { errors },
  } = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      type: defaultType,
      date: referenceDate,
      description: '',
      merchant: '',
      categoryId: '',
      accountId: activeAccounts[0]?.id ?? '',
      toAccountId: activeAccounts[1]?.id ?? '',
      currency: reportingCurrency,
      amount: 0,
      status: 'cleared',
      paymentReference: '',
      notes: '',
    },
  });

  const watchedType = watch('type');
  const watchedCurrency = watch('currency');

  useEffect(() => {
    if (!open || !db) return;
    if (editingTransaction) {
      reset({
        type: editingTransaction.type,
        date: editingTransaction.date,
        description: editingTransaction.description,
        merchant: editingTransaction.merchant ?? '',
        categoryId: editingTransaction.categoryId ?? '',
        accountId: editingTransaction.accountId,
        toAccountId: editingTransaction.toAccountId ?? '',
        currency: editingTransaction.currency,
        amount: fromMinorUnits(editingTransaction.amountMinor),
        appliedExchangeRate: editingTransaction.appliedExchangeRate,
        status: editingTransaction.status,
        paymentReference: editingTransaction.paymentReference ?? '',
        notes: editingTransaction.notes ?? '',
      });
    } else {
      const firstCat = db.categories.find(
        (c) => c.kind === (defaultType === 'income' ? 'income' : 'expense')
      );
      reset({
        type: defaultType,
        date: referenceDate,
        description: '',
        merchant: '',
        categoryId: defaultType === 'transfer' ? '' : firstCat?.id ?? '',
        accountId: activeAccounts[0]?.id ?? '',
        toAccountId: activeAccounts[1]?.id ?? '',
        currency: reportingCurrency,
        amount: undefined as unknown as number,
        status: 'cleared',
        paymentReference: '',
        notes: '',
      });
    }
  }, [open, editingTransaction, defaultType, db, activeAccounts, referenceDate, reportingCurrency, reset]);

  const categoriesForType = useMemo(
    () =>
      (db?.categories ?? []).filter(
        (c) => c.kind === (watchedType === 'income' ? 'income' : 'expense')
      ),
    [db?.categories, watchedType]
  );

  const watchedCategoryId = watch('categoryId');

  // Sync default category when switching between income and expense
  useEffect(() => {
    if (watchedType === 'transfer') return;
    const valid = categoriesForType.some((c) => c.id === watchedCategoryId);
    if (!valid && categoriesForType[0]) {
      setValue('categoryId', categoriesForType[0].id);
    }
  }, [watchedType, watchedCategoryId, categoriesForType, setValue]);

  const onSubmit = (values: FormOutput) => {
    const payload = {
      type: values.type,
      date: values.date,
      description: values.description,
      merchant: values.merchant,
      categoryId: values.type === 'transfer' ? undefined : values.categoryId,
      accountId: values.accountId,
      toAccountId: values.type === 'transfer' ? values.toAccountId : undefined,
      currency: values.currency as CurrencyCode,
      amountMajor: values.amount,
      appliedExchangeRate: values.appliedExchangeRate,
      status: values.status,
      paymentReference: values.paymentReference,
      notes: values.notes,
    };

    if (editingTransaction) {
      updateTransaction(editingTransaction.id, payload);
    } else {
      addTransaction(payload);
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingTransaction ? 'Edit Transaction' : 'New Transaction'}
      description="All ledger entries update balances, cash flow, and budgets in real time."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="transaction-form">
            {editingTransaction ? 'Save Changes' : 'Save Transaction'}
          </Button>
        </>
      }
    >
      <form id="transaction-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Select
            label="Transaction Type"
            {...register('type')}
            error={errors.type?.message}
            options={[
              { value: 'income', label: 'Income' },
              { value: 'expense', label: 'Expense' },
              { value: 'transfer', label: 'Account Transfer' },
            ]}
          />
          <Input label="Date" type="date" {...register('date')} error={errors.date?.message} />
          <Select
            label="Status"
            {...register('status')}
            options={[
              { value: 'cleared', label: 'Cleared' },
              { value: 'pending', label: 'Pending' },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Description"
            placeholder="e.g., AWS Cloud Hosting or Client Milestone"
            {...register('description')}
            error={errors.description?.message}
          />
          <Input
            label={watchedType === 'transfer' ? 'Reference Label' : 'Merchant / Client'}
            placeholder="e.g., Amazon Web Services"
            {...register('merchant')}
            error={errors.merchant?.message}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="Amount"
            type="number"
            step="0.01"
            placeholder="0.00"
            {...register('amount')}
            error={errors.amount?.message}
          />
          <Select
            label="Currency"
            {...register('currency')}
            options={[
              { value: 'INR', label: 'INR (₹)' },
              { value: 'USD', label: 'USD ($)' },
              { value: 'EUR', label: 'EUR (€)' },
              { value: 'GBP', label: 'GBP (£)' },
            ]}
          />
          {watchedCurrency !== reportingCurrency ? (
            <Input
              label={`Rate to ${reportingCurrency} (optional)`}
              type="number"
              step="0.0001"
              placeholder="Uses manual table"
              {...register('appliedExchangeRate')}
              error={errors.appliedExchangeRate?.message}
            />
          ) : (
            <Input
              label="Payment Reference"
              placeholder="e.g., NEFT-8821"
              {...register('paymentReference')}
            />
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label={watchedType === 'transfer' ? 'From Account' : 'Account'}
            {...register('accountId')}
            error={errors.accountId?.message}
            options={activeAccounts.map((a) => ({
              value: a.id,
              label: `${a.name} (${a.currency})`,
            }))}
          />

          {watchedType === 'transfer' ? (
            <Select
              label="To Account"
              {...register('toAccountId')}
              error={errors.toAccountId?.message}
              options={activeAccounts.map((a) => ({
                value: a.id,
                label: `${a.name} (${a.currency})`,
              }))}
            />
          ) : (
            <Select
              label="Category"
              {...register('categoryId')}
              error={errors.categoryId?.message}
              options={categoriesForType.map((c) => ({
                value: c.id,
                label: c.name,
              }))}
            />
          )}
        </div>

        <Textarea
          label="Notes"
          rows={2}
          placeholder="Optional accounting memo or tax note..."
          {...register('notes')}
          error={errors.notes?.message}
        />
      </form>
    </Modal>
  );
};
