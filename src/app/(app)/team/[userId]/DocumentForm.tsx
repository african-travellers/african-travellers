"use client";

import { useActionState, useRef } from "react";
import { deleteDocument, upsertDocument, DOCUMENT_TYPES } from "@/lib/actions/documents";
import { SubmitButton } from "@/components/SubmitButton";
import { inputCls, labelCls } from "@/components/ui";

export type DocumentView = {
  id: string;
  type: string;
  documentCountry: string | null;
  documentNumber: string | null;
  issueDate?: string | null;
  expiryDate?: string | null;
  issuePath: string | null;
};

export function DocumentForm({
  userId,
  canEdit,
  edit,
}: {
  userId: string;
  canEdit: boolean;
  edit?: DocumentView | null;
}) {
  const [state, action] = useActionState(upsertDocument, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form
      ref={formRef}
      action={action}
      className="space-y-3"
      onSubmit={() => {
        if (!edit) setTimeout(() => formRef.current?.reset(), 50);
      }}
    >
      {edit && <input type="hidden" name="id" value={edit.id} />}
      <input type="hidden" name="userId" value={userId} />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="type" className={labelCls}>
            Type
          </label>
          <select
            id="type"
            name="type"
            defaultValue={edit?.type ?? "PASSPORT"}
            className={inputCls}
          >
            {DOCUMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="documentCountry" className={labelCls}>
            Country (ISO-2)
          </label>
          <input
            id="documentCountry"
            name="documentCountry"
            className={inputCls}
            defaultValue={edit?.documentCountry ?? ""}
            placeholder="KE"
          />
        </div>
      </div>
      <div>
        <label htmlFor="documentNumber" className={labelCls}>
          Document number
        </label>
        <input
          id="documentNumber"
          name="documentNumber"
          className={inputCls}
          defaultValue={edit?.documentNumber ?? ""}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="issueDate" className={labelCls}>
            Issue date
          </label>
          <input
            id="issueDate"
            name="issueDate"
            type="date"
            className={inputCls}
            defaultValue={edit?.issueDate?.slice(0, 10) ?? ""}
          />
        </div>
        <div>
          <label htmlFor="expiryDate" className={labelCls}>
            Expiry date
          </label>
          <input
            id="expiryDate"
            name="expiryDate"
            type="date"
            className={inputCls}
            defaultValue={edit?.expiryDate?.slice(0, 10) ?? ""}
          />
        </div>
      </div>
      <div>
        <label htmlFor="file" className={labelCls}>
          Scan (PNG/JPG/PDF, optional)
        </label>
        <input id="file" name="file" type="file" accept="image/*,application/pdf" className={inputCls} />
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.success && <p className="text-sm text-emerald-600">{state.success}</p>}
      {canEdit && <SubmitButton>{edit ? "Save changes" : "Add document"}</SubmitButton>}
    </form>
  );
}

export function DeleteDocumentButton({
  id,
  className,
}: {
  id: string;
  className?: string;
}) {
  return (
    <form action={deleteDocument}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" className={className ?? "text-xs font-medium text-stone-400 hover:text-red-600"}>
        Remove
      </button>
    </form>
  );
}