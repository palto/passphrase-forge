"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@/components/ui/combobox";

export function ModelSelect({
  id,
  modelIds,
  value,
  onChange,
}: {
  id: string;
  modelIds: string[];
  value: string;
  onChange: (modelId: string) => void;
}) {
  const t = useTranslations("Admin.models");
  return (
    <Combobox
      items={modelIds}
      value={value}
      onValueChange={(modelId) => modelId && onChange(modelId)}
    >
      <ComboboxTrigger
        id={id}
        render={
          <Button
            variant="outline"
            className="w-72 max-w-full justify-between font-normal"
          />
        }
      >
        <span className="truncate">
          <ComboboxValue />
        </span>
      </ComboboxTrigger>
      <ComboboxContent>
        <ComboboxInput showTrigger={false} placeholder={t("search")} />
        <ComboboxEmpty>{t("none")}</ComboboxEmpty>
        <ComboboxList>
          {(modelId: string) => (
            <ComboboxItem key={modelId} value={modelId}>
              {modelId}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
