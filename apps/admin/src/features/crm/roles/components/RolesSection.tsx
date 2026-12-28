import { zodResolver } from "@hookform/resolvers/zod";
import {
  Badge,
  Button,
  Checkbox,
  Form,
  FormBanner,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Modal,
  toast,
} from "@outfiqe/design-system";
import { useApiMutation } from "@outfiqe/hooks";
import { useQuery } from "@tanstack/react-query";
import { useId, useMemo, useState } from "react";
import { useForm } from "react-hook-form";

import { CardRowSkeleton } from "@/components/CardRowSkeleton";
import { BrandOwnerOnlyNote } from "@/features/brand-workspace/components/BrandOwnerOnlyNote";
import { getBrandStaffErrorMessage } from "@/features/brand-workspace/utils/brandErrorMessage.utils";
import {
  type BrandPermissionSectionGroup,
  buildBrandRolePermissionKeys,
  groupBrandPermissionSections,
  listRoleAreaLabels,
  selectRoleFormPermissionKeys,
  toggleRolePermissionKey,
} from "@/features/brand-workspace/utils/brandRoleBuilder.utils";
import { getErrorMessage } from "@/lib/errorMessages";
import { FORM_VALIDATION_MODE } from "@/lib/formValidation";

import { crmApi } from "../../api/crmApi";
import type { Permission, Role } from "../../api/crmSchemas";
import { NO_PERMISSION_REASON, OWNER_ONLY_REASON } from "../../constants/blockedReasons";
import {
  organizationNameFormSchema,
  type OrganizationNameFormValues,
  roleFormSchema,
  type RoleFormValues,
} from "../schemas/roleForm.schema";

const ROLES_QUERY_KEY = ["crm-roles"];
const PERMISSIONS_QUERY_KEY = ["crm-permissions"];
const ORGANIZATION_QUERY_KEY = ["crm-organization"];
const ROLES_MANAGE_PERMISSION_KEY = "roles:manage";
const ORGANIZATION_UPDATE_PERMISSION_KEY = "org:update";

const NO_AREAS_SUMMARY = "No areas yet";

const describeBrandRoleAreas = (permissionKeys: string[]): string => {
  const areaLabels = listRoleAreaLabels(permissionKeys);
  return areaLabels.length > 0 ? areaLabels.join(", ") : NO_AREAS_SUMMARY;
};

const NON_SELECTABLE_PERMISSION_KEYS = new Set(["platform:access", "org:transfer_ownership"]);

type PermissionGroup = { group: string; permissions: Permission[] };

const groupSelectablePermissions = (permissions: Permission[]): PermissionGroup[] => {
  const byGroup = new Map<string, Permission[]>();
  for (const permission of permissions) {
    if (NON_SELECTABLE_PERMISSION_KEYS.has(permission.key)) continue;
    const existing = byGroup.get(permission.group) ?? [];
    existing.push(permission);
    byGroup.set(permission.group, existing);
  }
  return [...byGroup.entries()].map(([group, groupPermissions]) => ({
    group,
    permissions: groupPermissions,
  }));
};

type RoleFormModalProps = {
  permissionGroups: PermissionGroup[];
  brandSections: BrandPermissionSectionGroup[] | null;
  editingRole: Role | null;
  viewerIsSuperAdmin: boolean;
  viewerPermissionKeys: string[];
  onClose: () => void;
};

const RoleFormModal = ({
  permissionGroups,
  brandSections,
  editingRole,
  viewerIsSuperAdmin,
  viewerPermissionKeys,
  onClose,
}: RoleFormModalProps) => {
  const formId = useId();
  const form = useForm<RoleFormValues>({
    resolver: zodResolver(roleFormSchema),
    defaultValues: {
      name: editingRole?.name ?? "",
      permissionKeys: brandSections
        ? selectRoleFormPermissionKeys(editingRole?.permissionKeys ?? [])
        : (editingRole?.permissionKeys ?? []),
    },
    mode: FORM_VALIDATION_MODE,
  });
  const rolesOwnOriginalPermissionKeys = useMemo(
    () => new Set(editingRole?.permissionKeys ?? []),
    [editingRole],
  );
  const isPermissionBeyondViewersOwnGrant = (permissionKey: string) =>
    !viewerIsSuperAdmin &&
    !viewerPermissionKeys.includes(permissionKey) &&
    !rolesOwnOriginalPermissionKeys.has(permissionKey);

  const offeredViewKeys = new Set(
    brandSections
      ?.flatMap(({ areaGroups }) => areaGroups.flatMap(({ permissions }) => permissions))
      .map(({ key }) => key)
      .filter((key) => !isPermissionBeyondViewersOwnGrant(key)),
  );

  const toggleKey = (key: string) => {
    const current = form.getValues("permissionKeys");
    const toggledAlone = current.includes(key)
      ? current.filter((existingKey) => existingKey !== key)
      : [...current, key];
    const next = brandSections
      ? toggleRolePermissionKey(current, key, offeredViewKeys)
      : toggledAlone;
    form.setValue("permissionKeys", next, { shouldValidate: true, shouldTouch: true });
  };

  const save = useApiMutation({
    mutationFn: (values: RoleFormValues) => {
      const permissionKeys = brandSections
        ? buildBrandRolePermissionKeys(values.permissionKeys, editingRole?.permissionKeys ?? [])
        : values.permissionKeys;
      const body = { name: values.name.trim(), permissionKeys };
      return editingRole ? crmApi.updateRole(editingRole.id, body) : crmApi.createRole(body);
    },
    invalidateKeys: [ROLES_QUERY_KEY],
    successMessage: editingRole ? "Role updated." : "Role created.",
    onSuccess: () => onClose(),
  });

  const submitRole = form.handleSubmit((values) => save.mutate(values));
  const selectedKeys = form.watch("permissionKeys");

  const renderPermissionCheckbox = (permission: Permission) => {
    const disabled = isPermissionBeyondViewersOwnGrant(permission.key);
    return (
      <label
        key={permission.key}
        className="flex cursor-pointer items-center gap-2 text-sm text-foreground aria-disabled:cursor-not-allowed aria-disabled:text-muted-foreground"
        aria-disabled={disabled}
        title={disabled ? "You don't have this permission yourself" : undefined}
      >
        <Checkbox
          checked={selectedKeys.includes(permission.key)}
          disabled={disabled}
          onChange={() => toggleKey(permission.key)}
        />
        {permission.label}
      </label>
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={editingRole ? "Edit role" : "New role"}
      footer={
        <div className="space-y-3">
          {save.isError && (
            <FormBanner>
              {brandSections ? getBrandStaffErrorMessage(save.error) : getErrorMessage(save.error)}
            </FormBanner>
          )}
          <p className="text-sm text-destructive empty:hidden" role="alert">
            {form.formState.errors.permissionKeys?.message}
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form={formId} isLoading={save.isPending}>
              {editingRole ? "Save role" : "Create role"}
            </Button>
          </div>
        </div>
      }
    >
      <Form {...form}>
        <form id={formId} onSubmit={submitRole} noValidate className="space-y-4">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem className="mt-0 space-y-1.5">
                <FormLabel className="text-xs font-normal text-muted-foreground">
                  Role name
                </FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <fieldset className="space-y-4">
            <legend className="text-xs text-muted-foreground">Permissions</legend>
            {brandSections
              ? brandSections.map(({ id, heading, note, areaGroups }) => (
                  <section key={id} aria-labelledby={`${formId}-${id}`} className="space-y-4">
                    <div>
                      <h3
                        id={`${formId}-${id}`}
                        className="font-display text-base font-bold text-foreground"
                      >
                        {heading}
                      </h3>
                      {note && <p className="text-xs text-muted-foreground">{note}</p>}
                    </div>
                    {areaGroups.map(({ area, permissions }) => (
                      <fieldset key={area.id} className="space-y-2">
                        <legend className="text-sm font-semibold text-foreground">
                          {area.label}
                        </legend>
                        <p className="text-xs text-muted-foreground">{area.description}</p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {permissions.map(renderPermissionCheckbox)}
                        </div>
                      </fieldset>
                    ))}
                  </section>
                ))
              : permissionGroups.map((permissionGroup) => (
                  <div key={permissionGroup.group} className="space-y-2">
                    <p className="text-sm font-semibold text-foreground">{permissionGroup.group}</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {permissionGroup.permissions.map(renderPermissionCheckbox)}
                    </div>
                  </div>
                ))}
          </fieldset>

          {brandSections && <BrandOwnerOnlyNote />}
        </form>
      </Form>
    </Modal>
  );
};

const DeleteRoleModal = ({ role, onClose }: { role: Role; onClose: () => void }) => {
  const remove = useApiMutation({
    mutationFn: () => crmApi.deleteRole(role.id),
    invalidateKeys: [ROLES_QUERY_KEY],
    successMessage: "Role deleted.",
    onSuccess: () => onClose(),
  });

  return (
    <Modal open onClose={onClose} title="Delete role">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Delete <strong>{role.name}</strong>? This can&apos;t be undone.
        </p>
        {remove.isError && <FormBanner>{getErrorMessage(remove.error)}</FormBanner>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            isLoading={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Delete role
          </Button>
        </div>
      </div>
    </Modal>
  );
};

const OrganizationNameCard = ({
  currentName,
  blockedReason,
}: {
  currentName: string;
  blockedReason: string | undefined;
}) => {
  const form = useForm<OrganizationNameFormValues>({
    resolver: zodResolver(organizationNameFormSchema),
    defaultValues: { name: currentName },
    mode: FORM_VALIDATION_MODE,
  });

  const rename = useApiMutation({
    mutationFn: (values: OrganizationNameFormValues) =>
      crmApi.updateOrganization({ name: values.name.trim() }),
    invalidateKeys: [ORGANIZATION_QUERY_KEY],
    successMessage: "Organization name updated.",
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const submitName = form.handleSubmit((values) => rename.mutate(values));
  const isUnchanged = form.watch("name").trim() === currentName;

  return (
    <Form {...form}>
      <form
        onSubmit={submitName}
        noValidate
        className="flex flex-wrap items-start gap-3 rounded-xl border border-border bg-card p-4"
      >
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem className="mt-0 min-w-56 flex-1 space-y-1.5">
              <FormLabel className="text-xs font-normal text-muted-foreground">
                Organization name
              </FormLabel>
              <FormControl>
                <Input {...field} readOnly={Boolean(blockedReason)} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button
          type="submit"
          disabledReason={blockedReason}
          disabled={isUnchanged}
          isLoading={rename.isPending}
          className="mt-[22px]"
        >
          Save
        </Button>
      </form>
    </Form>
  );
};

type RolesSectionProps = {
  organizationName: string;
  viewerIsSuperAdmin: boolean;
  viewerPermissionKeys: string[];
  isBrandWorkspace?: boolean;
};

export const RolesSection = ({
  organizationName,
  viewerIsSuperAdmin,
  viewerPermissionKeys,
  isBrandWorkspace = false,
}: RolesSectionProps) => {
  const canManageRoles = isBrandWorkspace
    ? viewerIsSuperAdmin
    : viewerIsSuperAdmin || viewerPermissionKeys.includes(ROLES_MANAGE_PERMISSION_KEY);
  const manageBlockedReason = isBrandWorkspace ? OWNER_ONLY_REASON : NO_PERMISSION_REASON;
  const rolesBlockedReason = canManageRoles ? undefined : manageBlockedReason;
  const canRenameOrganization =
    viewerIsSuperAdmin || viewerPermissionKeys.includes(ORGANIZATION_UPDATE_PERMISSION_KEY);

  const {
    data: roles,
    isLoading: rolesLoading,
    error: rolesError,
  } = useQuery({ queryKey: ROLES_QUERY_KEY, queryFn: crmApi.listRoles });

  const { data: permissions } = useQuery({
    queryKey: PERMISSIONS_QUERY_KEY,
    queryFn: crmApi.listPermissions,
  });

  const permissionGroups = useMemo(
    () => groupSelectablePermissions(permissions ?? []),
    [permissions],
  );

  const brandSections = useMemo(
    () => (isBrandWorkspace ? groupBrandPermissionSections(permissions ?? []) : null),
    [isBrandWorkspace, permissions],
  );
  const hasSelectablePermissions = (brandSections ?? permissionGroups).length > 0;

  const [creating, setCreating] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [deletingRole, setDeletingRole] = useState<Role | null>(null);

  return (
    <div className="space-y-8">
      <OrganizationNameCard
        currentName={organizationName}
        blockedReason={canRenameOrganization ? undefined : NO_PERMISSION_REASON}
      />

      <div>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-foreground">Roles</h2>
          {(rolesBlockedReason || hasSelectablePermissions) && (
            <Button size="sm" disabledReason={rolesBlockedReason} onClick={() => setCreating(true)}>
              New role
            </Button>
          )}
        </div>

        <div className="mt-3 space-y-3">
          {rolesLoading && (
            <CardRowSkeleton
              textLineCount={1}
              actions={[
                { label: "Edit", size: "sm" },
                { label: "Delete", size: "sm" },
              ]}
            />
          )}
          {rolesError && <FormBanner>{getErrorMessage(rolesError)}</FormBanner>}

          {roles?.map((role) => (
            <div
              key={role.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4"
            >
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-base font-bold text-foreground">{role.name}</h3>
                  {role.isBuiltIn && (
                    <Badge tone="neutral" showDot={false}>
                      Built-in
                    </Badge>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {isBrandWorkspace
                    ? describeBrandRoleAreas(role.permissionKeys)
                    : `${role.permissionKeys.length} permission${role.permissionKeys.length === 1 ? "" : "s"}`}
                </p>
              </div>

              {!role.isBuiltIn && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabledReason={rolesBlockedReason}
                    onClick={() => setEditingRole(role)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabledReason={rolesBlockedReason}
                    onClick={() => setDeletingRole(role)}
                  >
                    Delete
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {isBrandWorkspace && <BrandOwnerOnlyNote />}

      {(creating || editingRole) && (
        <RoleFormModal
          permissionGroups={permissionGroups}
          brandSections={brandSections}
          editingRole={editingRole}
          viewerIsSuperAdmin={viewerIsSuperAdmin}
          viewerPermissionKeys={viewerPermissionKeys}
          onClose={() => {
            setCreating(false);
            setEditingRole(null);
          }}
        />
      )}

      {deletingRole && (
        <DeleteRoleModal role={deletingRole} onClose={() => setDeletingRole(null)} />
      )}
    </div>
  );
};
