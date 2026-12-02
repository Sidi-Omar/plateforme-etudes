"use client";

import { useState } from "react";
import { deleteLearner } from "@/server/actions/learners";
import { useI18n } from "@/lib/i18n/provider";
import { SubmitButton } from "./submit-button";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";

export function DeleteLearner({ id }: { id: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button type="button" variant="destructive" onClick={() => setOpen(true)}>
        {t("common.delete")}
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("learner.deleteTitle")}</DialogTitle>
          <DialogDescription>{t("learner.deleteBody")}</DialogDescription>
        </DialogHeader>
        <form action={deleteLearner} className="flex justify-end gap-2">
          <input type="hidden" name="id" value={id} />
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            {t("common.cancel")}
          </Button>
          <SubmitButton label={t("common.delete")} pendingLabel={t("common.saving")} variant="destructive" />
        </form>
      </DialogContent>
    </Dialog>
  );
}
