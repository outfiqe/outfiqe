import { zodResolver } from "@hookform/resolvers/zod";
import {
  Badge,
  Button,
  Form,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Select,
  toast,
} from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";

import { CardRowSkeleton } from "@/components/CardRowSkeleton";
import { BRAND_SEAT_USAGE_QUERY_KEY } from "@/features/brand-workspace/hooks/useBrandSeatUsage";
import { getBrandStaffErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";
import { DEFAULT_SKELETON_ROW_COUNT } from "@/lib/skeletons";

import { crmApi } from "../api/crmApi";
import type { OrganizationInviteStatusValue } from "../api/crmSchemas";
import {
  crmInviteFormSchema,
  type CrmInviteFormValues,
  EMPTY_CRM_INVITE_FORM,
} from "../schemas/crmInviteForm.schema";

const INVITE_INVALIDATE_KEYS = [["crm-invites"], BRAND_SEAT_USAGE_QUERY_KEY];

const STATUS_TONE: Record<OrganizationInviteStatusValue, "neutral" | "positive" | "negative"> = {
  PENDING: "neutral",
  ACCEPTED: "positive",
  REVOKED: "negative",
  EXPIRED: "negative",
};

const MEMBER_INVITE_COPY = {
  heading: "Invite a staff member",
  hint: "If they don\u2019t have an Outfiqe account yet, they\u2019ll set a name and password from the invite email before joining.",
} as const;

const BRAND_STAFF_INVITE_COPY = {
  heading: "Invite staff",
  hint: "Staff sign in with their personal Outfiqe shopper account, not a separate work login. If they don\u2019t have one yet, they\u2019ll create it from the invite email. Accounts that belong to brands, riders or Outfiqe staff can\u2019t be added.",
} as const;

type InviteSectionProps = {
  viewerIsSuperAdmin: boolean;
  viewerPermissionKeys: string[];
  isBrandWorkspace?: boolean;
};

export const InviteSection = ({
  viewerIsSuperAdmin,
  viewerPermissionKeys,
  isBrandWorkspace = false,
}: InviteSectionProps) => {
  const copy = isBrandWorkspace ? BRAND_STAFF_INVITE_COPY : MEMBER_INVITE_COPY;
  const toErrorMessage = isBrandWorkspace ? getBrandStaffErrorMessage : getErrorMessage;
  const {
    data: invites,
    isLoading,
    error,
  } = useQuery({ queryKey: ["crm-invites"], queryFn: crmApi.listInvites });
  const { data: roles } = useQuery({ queryKey: ["crm-roles"], queryFn: crmApi.listRoles });

  const assignableRoles =
    roles?.filter(
      (role) =>
        viewerIsSuperAdmin ||
        role.permissionKeys.every((key) => viewerPermissionKeys.includes(key)),
    ) ?? [];

  const form = useForm<CrmInviteFormValues>({
    resolver: zodResolver(crmInviteFormSchema),
    defaultValues: EMPTY_CRM_INVITE_FORM,
    mode: FORM_VALIDATION_MODE,
  });

  const invite = useApiMutation({
    mutationFn: (values: CrmInviteFormValues) => crmApi.createInvite(values.email, values.roleId),
    invalidateKeys: INVITE_INVALIDATE_KEYS,
    successMessage: (_result, values) => `Invite sent to ${values.email}.`,
    onSuccess: () => form.resetField("email"),
  });

  const revoke = useApiMutation({
    mutationFn: (inviteId: string) => crmApi.revokeInvite(inviteId),
    invalidateKeys: INVITE_INVALIDATE_KEYS,
    successMessage: "Invite revoked.",
    onError: (mutationError) => toast.error(toErrorMessage(mutationError)),
  });

  const submitInvite = form.handleSubmit((values) => invite.mutate(values));

  return (
    <div>
      <h2 className="font-display text-lg font-bold text-foreground">{copy.heading}</h2>

      <Form {...form}>
        <form
          onSubmit={submitInvite}
          noValidate
          className="mt-3 flex flex-wrap items-start gap-3 rounded-xl border border-border bg-card p-4"
        >
          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem className="mt-0 w-64 space-y-1.5 max-sm:w-full">
                <FormLabel className="text-xs font-normal text-muted-foreground">Email</FormLabel>
                <FormControl>
                  <Input type="email" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="roleId"
            render={({ field }) => (
              <FormItem className="mt-0 w-40 space-y-1.5 max-sm:w-full">
                <FormLabel className="text-xs font-normal text-muted-foreground">Role</FormLabel>
                <FormControl>
                  <Select {...field}>
                    <option value="">Select a role</option>
                    {assignableRoles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </Select>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <Button type="submit" isLoading={invite.isPending} className="mt-[22px]">
            Send invite
          </Button>
        </form>
      </Form>

      <p className="mt-2 text-xs text-muted-foreground">{copy.hint}</p>

      {invite.isError && <FormBanner className="mt-3">{toErrorMessage(invite.error)}</FormBanner>}

      <h3 className="mt-6 font-display text-base font-bold text-foreground">Pending invites</h3>
      <div className="mt-3 space-y-3">
        {isLoading &&
          Array.from({ length: DEFAULT_SKELETON_ROW_COUNT }).map((_, index) => (
            <CardRowSkeleton
              key={index}
              hasSmallTitle
              textLineCount={1}
              actions={[{ label: "Revoke", size: "sm" }]}
            />
          ))}
        {error && <p className="text-sm text-destructive">{getErrorMessage(error)}</p>}
        {!isLoading && !error && invites?.length === 0 && (
          <p className="text-sm text-muted-foreground">No invites yet.</p>
        )}

        {invites?.map((pendingInvite) => (
          <div
            key={pendingInvite.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4"
          >
            <div className="max-sm:min-w-0">
              <div className="flex items-center gap-2 max-sm:flex-wrap">
                <h4 className="break-all font-display text-sm font-bold text-foreground">
                  {pendingInvite.email}
                </h4>
                <Badge tone={STATUS_TONE[pendingInvite.status]} showDot={false}>
                  {pendingInvite.status}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{pendingInvite.roleName}</p>
            </div>

            {pendingInvite.status === "PENDING" && (
              <Button
                variant="outline"
                size="sm"
                disabled={revoke.isPending}
                onClick={() => revoke.mutate(pendingInvite.id)}
              >
                Revoke
              </Button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
