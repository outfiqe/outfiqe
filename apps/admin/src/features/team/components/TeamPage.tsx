import { zodResolver } from "@hookform/resolvers/zod";
import { RecordRow, StatusBadge, type StatusDescription } from "@outfiqe/components";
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
  Select,
} from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";

import { LoadedRecordList } from "@/components/LoadedRecordList";
import { useAuth } from "@/features/auth/components/AuthContext";
import { platformRolesApi } from "@/features/platform-roles/api/platformRolesApi";
import { PlatformRolesSection } from "@/features/platform-roles/components/PlatformRolesSection";
import { PlatformTeamSection } from "@/features/platform-roles/components/PlatformTeamSection";
import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";

import { teamApi } from "../api/teamApi";
import { adminInviteStatusSchema, type AdminInviteSummary } from "../api/teamSchemas";
import {
  EMPTY_INVITE_FORM,
  inviteFormSchema,
  type InviteFormValues,
} from "../schemas/inviteForm.schema";

const INVITE_STATUS_DESCRIPTION: Record<AdminInviteSummary["status"], StatusDescription> = {
  PENDING: { label: "Pending", tone: "neutral" },
  ACCEPTED: { label: "Accepted", tone: "positive" },
  EXPIRED: { label: "Expired", tone: "negative" },
};
const INVITE_STATUS_FILTER = {
  label: "Filter by invite status",
  options: adminInviteStatusSchema.options.map((value) => ({
    value,
    label: INVITE_STATUS_DESCRIPTION[value].label,
  })),
  statusOf: ({ status }: AdminInviteSummary) => status,
};
const INVITE_NOUN = { singular: "invite", plural: "invites" };

export const TeamPage = () => {
  const { state: authState } = useAuth();
  const isCoFounder = authState.status === "signed-in" && authState.user.isCoFounder;

  const {
    data: inviteList,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["admin-invites"],
    queryFn: teamApi.list,
  });
  const invites = inviteList?.invites ?? [];

  const { data: roles } = useQuery({
    queryKey: ["platform-roles"],
    queryFn: platformRolesApi.listRoles,
    enabled: isCoFounder,
  });

  const form = useForm<InviteFormValues>({
    resolver: zodResolver(inviteFormSchema),
    defaultValues: EMPTY_INVITE_FORM,
    mode: FORM_VALIDATION_MODE,
  });

  const invite = useApiMutation({
    mutationFn: (values: InviteFormValues) =>
      teamApi.invite(values.email, values.name, values.roleId),
    invalidateKeys: [["admin-invites"]],
    successMessage: (_result, values) => `Invite sent to ${values.email}.`,
    onSuccess: () => form.reset(EMPTY_INVITE_FORM),
  });

  const submitInvite = form.handleSubmit((values) => invite.mutate(values));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Team</h1>

        {isCoFounder ? (
          <Form {...form}>
            <form
              onSubmit={submitInvite}
              noValidate
              className="mt-5 flex flex-wrap items-start gap-3 rounded-xl border border-border bg-card p-4"
            >
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem className="mt-0 w-48 space-y-1.5">
                    <FormLabel className="text-xs font-normal text-muted-foreground">
                      Name
                    </FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem className="mt-0 w-64 space-y-1.5">
                    <FormLabel className="text-xs font-normal text-muted-foreground">
                      Email
                    </FormLabel>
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
                  <FormItem className="mt-0 w-40 space-y-1.5">
                    <FormLabel className="text-xs font-normal text-muted-foreground">
                      Role
                    </FormLabel>
                    <FormControl>
                      <Select {...field}>
                        <option value="">Select a role</option>
                        {roles?.map((role) => (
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
                Invite admin
              </Button>
            </form>
          </Form>
        ) : (
          !isLoading && (
            <p className="mt-5 text-sm text-muted-foreground">
              You don&rsquo;t have permission to invite new admins.
            </p>
          )
        )}
        {invite.isError && (
          <FormBanner className="mt-3">{getErrorMessage(invite.error)}</FormBanner>
        )}

        <div className="mt-6">
          <LoadedRecordList
            label="Admin invites"
            noun={INVITE_NOUN}
            records={invites}
            searchPlaceholder="Search by name, email or role"
            searchableTextsOf={({ name, email, roleName }) => [name, email, roleName]}
            statusFilter={INVITE_STATUS_FILTER}
            isLoading={isLoading}
            errorMessage={error ? getErrorMessage(error) : null}
            onRetry={() => void refetch()}
            emptyMessage="No invites yet."
            renderRecord={({ name, email, roleName, status, isCoFounder: isInviteeCoFounder }) => (
              <RecordRow
                title={name}
                details={
                  <>
                    <span className="block">{email}</span>
                    <span className="block">{roleName}</span>
                  </>
                }
                trailing={
                  <>
                    {isInviteeCoFounder && <StatusBadge label="Co-founder" tone="positive" />}
                    <StatusBadge {...INVITE_STATUS_DESCRIPTION[status]} />
                  </>
                }
              />
            )}
          />
        </div>
      </div>

      {isCoFounder && (
        <>
          <PlatformRolesSection />
          <PlatformTeamSection />
        </>
      )}
    </div>
  );
};
