import { zodResolver } from "@hookform/resolvers/zod";
import {
  Button,
  Form,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Modal,
} from "@outfiqe/design-system";
import { useForm } from "react-hook-form";

import { FORM_VALIDATION_MODE } from "@/lib/formValidation";

import { areaNameFormSchema, type AreaNameFormValues } from "../schemas/areaName.schema";

type AreaNameModalProps = {
  title: string;
  submitLabel: string;
  initialName: string;
  isPending: boolean;
  submitErrorMessage: string | null;
  onSubmit: (name: string) => void;
  onClose: () => void;
};

export const AreaNameModal = ({
  title,
  submitLabel,
  initialName,
  isPending,
  submitErrorMessage,
  onSubmit,
  onClose,
}: AreaNameModalProps) => {
  const form = useForm<AreaNameFormValues>({
    resolver: zodResolver(areaNameFormSchema),
    defaultValues: { name: initialName },
    mode: FORM_VALIDATION_MODE,
  });

  const submitAreaName = form.handleSubmit(({ name }) => onSubmit(name));

  return (
    <Modal open onClose={onClose} title={title}>
      <Form {...form}>
        <form onSubmit={submitAreaName} noValidate className="space-y-4">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel className="text-xs font-normal text-muted-foreground">
                  Area name
                </FormLabel>
                <FormControl>
                  <Input autoFocus {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {submitErrorMessage && <FormBanner>{submitErrorMessage}</FormBanner>}
          <Button type="submit" isLoading={isPending}>
            {submitLabel}
          </Button>
        </form>
      </Form>
    </Modal>
  );
};
