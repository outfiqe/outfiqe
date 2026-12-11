import { randomUUID } from "node:crypto";

import { addMinutes, subMinutes } from "date-fns";
import request from "supertest";
import { describe, expect, it } from "vitest";

import { HTTP_STATUS } from "#constants/http.constants.js";
import { prisma } from "#db/prisma.js";
import {
  BankType,
  ConversationType,
  MessageKind,
  NotificationType,
  OutfitMemberRole,
  OutfitPhotoKind,
} from "#generated/prisma/enums.js";
import { createUser } from "#test/integration/auth-fixtures.js";
import { createImageAsset } from "#test/integration/creator-look-fixtures.js";
import { authHeaderFor } from "#test/integration/support-fixtures.js";
import { testApp } from "#test/integration/test-app.js";
import {
  createOpenPolicy,
  createUser as createWithdrawUser,
  grantAvailableCommission,
} from "#test/integration/withdraw-fixtures.js";

import {
  DATA_EXPORT_MESSAGES_PER_CONVERSATION_LIMIT,
  ERASED_ACCOUNT_NAME,
} from "./account-privacy.constants.js";

const OTHER_PERSON_NAME = "Maya Quill";
const FULL_ACCOUNT_NUMBER_CIPHERTEXT = "ciphertext-must-never-leave";
const QR_CODE_URL = "https://cdn.outfiqe.test/qr-must-never-leave.png";
const MINUTES_BETWEEN_MESSAGES = 10;

const exportDataFor = async (userId: string) => {
  const response = await request(testApp)
    .get("/api/account/data-export")
    .set("Authorization", authHeaderFor(userId));
  expect(response.status).toBe(HTTP_STATUS.OK);
  return response.body.data;
};

const createNamedUser = async (name: string) => {
  const { user } = await createUser();
  return prisma.user.update({ where: { id: user.id }, data: { name } });
};

const createConversationBetween = (
  type: ConversationType,
  members: { userId: string; joinedAt?: Date }[],
) =>
  prisma.conversation.create({
    data: {
      type,
      directKey: type === ConversationType.DIRECT ? randomUUID() : null,
      participants: { create: members },
    },
  });

const sendMessage = (
  conversationId: string,
  senderId: string,
  body: string,
  createdAt: Date,
  extra: Partial<{ deletedAt: Date; kind: MessageKind; outfitId: string }> = {},
) =>
  prisma.message.create({
    data: { conversationId, senderId, body, createdAt, ...extra },
  });

describe("GET /api/account/data-export: builds, wallet, bank accounts and notifications", () => {
  it("exports each collection with only the allowed fields", async () => {
    const { user: caller } = await createUser();
    const outfit = await prisma.outfit.create({
      data: {
        title: "Wedding guest build",
        members: { create: { userId: caller.id, role: OutfitMemberRole.OWNER } },
      },
    });
    const asset = await createImageAsset(caller.id);
    await prisma.outfitPhoto.create({
      data: {
        outfitId: outfit.id,
        uploaderId: caller.id,
        kind: OutfitPhotoKind.TRY_ON,
        imageAssetId: asset.id,
        imageUrl: "https://cdn.outfiqe.test/build-photo.jpg",
      },
    });
    const bank = await prisma.nepalBank.create({
      data: {
        name: "Himalayan Test Bank",
        code: randomUUID().slice(0, 8),
        type: BankType.COMMERCIAL,
      },
    });
    const bankAccount = await prisma.bankAccount.create({
      data: {
        userId: caller.id,
        bankId: bank.id,
        accountName: "Caller Name",
        accountNumberCiphertext: FULL_ACCOUNT_NUMBER_CIPHERTEXT,
        accountNumberLast4: "9876",
        branchName: "Thamel",
        qrCodeImageUrl: QR_CODE_URL,
        isVerified: true,
        isDefault: true,
      },
    });
    const commission = await grantAvailableCommission(caller.id, 1_500);
    const policy = await createOpenPolicy("CREATOR");
    const requester = await createWithdrawUser("CREATOR");
    await prisma.withdrawRequest.create({
      data: {
        ownerType: "CREATOR",
        requestedById: caller.id,
        creatorId: caller.id,
        bankAccountId: bankAccount.id,
        policyId: policy.id,
        amount: 1_500,
      },
    });
    await prisma.withdrawRequest.create({
      data: {
        ownerType: "CREATOR",
        requestedById: requester.id,
        creatorId: requester.id,
        policyId: policy.id,
        amount: 7_777,
      },
    });
    await prisma.notification.create({
      data: { recipientId: caller.id, type: NotificationType.NEW_FOLLOWER },
    });

    const exported = await exportDataFor(caller.id);

    expect(exported.builds).toMatchObject([
      { role: OutfitMemberRole.OWNER, build: { id: outfit.id, title: "Wedding guest build" } },
    ]);
    expect(exported.buildPhotos).toMatchObject([
      { outfitId: outfit.id, imageUrl: "https://cdn.outfiqe.test/build-photo.jpg" },
    ]);
    expect(exported.commissions).toHaveLength(1);
    expect(exported.commissions[0]).toMatchObject({
      id: commission.id,
      amount: 1_500,
      status: "AVAILABLE",
    });
    expect(exported.commissions[0].orderId).toEqual(expect.any(String));
    expect(Object.keys(exported.commissions[0])).not.toContain("orderItem");
    expect(exported.withdrawals).toHaveLength(1);
    expect(exported.withdrawals[0]).toMatchObject({ amount: 1_500, bankAccountLast4: "9876" });
    expect(exported.bankAccounts).toEqual([
      expect.objectContaining({
        bankName: "Himalayan Test Bank",
        accountName: "Caller Name",
        branchName: "Thamel",
        accountNumberLast4: "9876",
        isVerified: true,
        isDefault: true,
      }),
    ]);
    expect(exported.notifications).toMatchObject([
      { type: NotificationType.NEW_FOLLOWER, isRead: false },
    ]);

    const serialized = JSON.stringify(exported);
    for (const secret of [
      FULL_ACCOUNT_NUMBER_CIPHERTEXT,
      QR_CODE_URL,
      "accountNumberCiphertext",
      "qrCodeImageUrl",
      "7777",
    ]) {
      expect(serialized).not.toContain(secret);
    }
  });
});

describe("GET /api/account/data-export: conversations", () => {
  it("includes the other participants' messages from the caller's join date onwards", async () => {
    const caller = await createNamedUser("Caller Person");
    const otherPerson = await createNamedUser(OTHER_PERSON_NAME);
    const joinedAt = new Date();
    const conversation = await createConversationBetween(ConversationType.DIRECT, [
      { userId: caller.id, joinedAt },
      { userId: otherPerson.id },
    ]);
    await sendMessage(
      conversation.id,
      otherPerson.id,
      "Before you joined",
      subMinutes(joinedAt, 5),
    );
    await sendMessage(conversation.id, otherPerson.id, "Hello caller", addMinutes(joinedAt, 1));
    await sendMessage(conversation.id, caller.id, "Hello back", addMinutes(joinedAt, 2));

    const { conversations } = await exportDataFor(caller.id);

    expect(conversations).toHaveLength(1);
    expect(conversations[0].participants).toEqual(
      expect.arrayContaining([
        { name: OTHER_PERSON_NAME, handle: otherPerson.handle },
        { name: "Caller Person", handle: caller.handle },
      ]),
    );
    expect(conversations[0].messages).toMatchObject([
      { body: "Hello caller", sender: { isYou: false, name: OTHER_PERSON_NAME } },
      { body: "Hello back", sender: { isYou: true } },
    ]);
  });

  it("leaves out conversations the caller is not in, and support conversations", async () => {
    const caller = await createNamedUser("Caller Person");
    const otherPerson = await createNamedUser(OTHER_PERSON_NAME);
    const thirdPerson = await createNamedUser("Third Person");
    const strangers = await createConversationBetween(ConversationType.DIRECT, [
      { userId: otherPerson.id },
      { userId: thirdPerson.id },
    ]);
    await sendMessage(strangers.id, otherPerson.id, "A private chat between others", new Date());
    const support = await createConversationBetween(ConversationType.SUPPORT, [
      { userId: caller.id },
      { userId: otherPerson.id },
    ]);
    await sendMessage(support.id, otherPerson.id, "A support conversation message", new Date());

    const { conversations } = await exportDataFor(caller.id);

    expect(conversations).toEqual([]);
  });

  it("exports a deleted message as a date only, whoever sent it", async () => {
    const caller = await createNamedUser("Caller Person");
    const otherPerson = await createNamedUser(OTHER_PERSON_NAME);
    const conversation = await createConversationBetween(ConversationType.GROUP, [
      { userId: caller.id, joinedAt: subMinutes(new Date(), 60) },
      { userId: otherPerson.id },
    ]);
    const deletedByOther = await sendMessage(
      conversation.id,
      otherPerson.id,
      "Secret deleted words",
      new Date(),
      {
        deletedAt: new Date(),
      },
    );
    await prisma.messageAttachment.create({
      data: {
        messageId: deletedByOther.id,
        url: "https://cdn.outfiqe.test/gone.jpg",
        mimeType: "image/jpeg",
      },
    });
    await sendMessage(conversation.id, caller.id, "My deleted words", new Date(), {
      deletedAt: new Date(),
    });
    const kept = await sendMessage(
      conversation.id,
      otherPerson.id,
      "Kept words",
      addMinutes(new Date(), 1),
    );
    await prisma.messageAttachment.create({
      data: {
        messageId: kept.id,
        url: "https://cdn.outfiqe.test/kept.jpg",
        mimeType: "image/jpeg",
      },
    });

    const { conversations } = await exportDataFor(caller.id);

    const deletedMessages = conversations[0].messages.filter(
      (message: { deleted: boolean }) => message.deleted,
    );
    expect(deletedMessages).toHaveLength(2);
    for (const deletedMessage of deletedMessages) {
      expect(Object.keys(deletedMessage).sort()).toEqual(["deleted", "id", "sentAt"]);
    }
    expect(conversations[0].messages.at(-1)).toMatchObject({
      body: "Kept words",
      attachments: [{ url: "https://cdn.outfiqe.test/kept.jpg", mimeType: "image/jpeg" }],
    });
    const serialized = JSON.stringify(conversations);
    expect(serialized).not.toContain("Secret deleted words");
    expect(serialized).not.toContain("My deleted words");
    expect(serialized).not.toContain("gone.jpg");
  });

  it("describes system and build card messages and never exposes other people's email or phone", async () => {
    const caller = await createNamedUser("Caller Person");
    const otherPerson = await createNamedUser(OTHER_PERSON_NAME);
    const outfit = await prisma.outfit.create({ data: { title: "Shared build" } });
    const conversation = await createConversationBetween(ConversationType.GROUP, [
      { userId: caller.id, joinedAt: subMinutes(new Date(), 60) },
      { userId: otherPerson.id },
    ]);
    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderId: otherPerson.id,
        kind: MessageKind.SYSTEM,
        systemEvent: { type: "GROUP_CREATED", groupName: "Weekend" },
      },
    });
    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderId: otherPerson.id,
        kind: MessageKind.OUTFIT_CARD,
        outfitId: outfit.id,
      },
    });

    const { conversations } = await exportDataFor(caller.id);

    expect(conversations[0].messages).toMatchObject([
      { kind: MessageKind.SYSTEM, description: `${OTHER_PERSON_NAME} created the group` },
      { kind: MessageKind.OUTFIT_CARD, outfitId: outfit.id },
    ]);
    const serialized = JSON.stringify(conversations);
    expect(serialized).not.toContain(otherPerson.email);
    expect(serialized).not.toContain(otherPerson.phone ?? "no-phone");
    expect(serialized).not.toContain("systemEvent");
  });

  it("includes a blocked participant's messages only up to the block", async () => {
    const caller = await createNamedUser("Caller Person");
    const otherPerson = await createNamedUser(OTHER_PERSON_NAME);
    const joinedAt = subMinutes(new Date(), 120);
    const blockedAt = subMinutes(new Date(), 60);
    const conversation = await createConversationBetween(ConversationType.DIRECT, [
      { userId: caller.id, joinedAt },
      { userId: otherPerson.id },
    ]);
    await prisma.chatBlock.create({
      data: { blockerId: caller.id, blockedId: otherPerson.id, createdAt: blockedAt },
    });
    await sendMessage(
      conversation.id,
      otherPerson.id,
      "Said before the block",
      subMinutes(blockedAt, MINUTES_BETWEEN_MESSAGES),
    );
    await sendMessage(
      conversation.id,
      otherPerson.id,
      "Said after the block",
      addMinutes(blockedAt, MINUTES_BETWEEN_MESSAGES),
    );
    await sendMessage(
      conversation.id,
      caller.id,
      "My own after the block",
      addMinutes(blockedAt, MINUTES_BETWEEN_MESSAGES),
    );

    const { conversations } = await exportDataFor(caller.id);

    const bodies = conversations[0].messages.map((message: { body: string }) => message.body);
    expect(bodies).toEqual(["Said before the block", "My own after the block"]);
  });

  it("applies the same cut-off when the other person blocked the caller", async () => {
    const caller = await createNamedUser("Caller Person");
    const otherPerson = await createNamedUser(OTHER_PERSON_NAME);
    const blockedAt = subMinutes(new Date(), 60);
    const conversation = await createConversationBetween(ConversationType.DIRECT, [
      { userId: caller.id, joinedAt: subMinutes(new Date(), 120) },
      { userId: otherPerson.id },
    ]);
    await prisma.chatBlock.create({
      data: { blockerId: otherPerson.id, blockedId: caller.id, createdAt: blockedAt },
    });
    await sendMessage(
      conversation.id,
      otherPerson.id,
      "Said before the block",
      subMinutes(blockedAt, MINUTES_BETWEEN_MESSAGES),
    );
    await sendMessage(
      conversation.id,
      otherPerson.id,
      "Said after the block",
      addMinutes(blockedAt, MINUTES_BETWEEN_MESSAGES),
    );

    const { conversations } = await exportDataFor(caller.id);

    expect(conversations[0].messages).toMatchObject([{ body: "Said before the block" }]);
  });

  it("shows an erased participant under the erased placeholder name", async () => {
    const caller = await createNamedUser("Caller Person");
    const erased = await createNamedUser(ERASED_ACCOUNT_NAME);
    const conversation = await createConversationBetween(ConversationType.DIRECT, [
      { userId: caller.id, joinedAt: subMinutes(new Date(), 60) },
      { userId: erased.id },
    ]);
    await sendMessage(conversation.id, erased.id, "Goodbye", new Date());

    const { conversations } = await exportDataFor(caller.id);

    expect(conversations[0].messages).toMatchObject([
      { body: "Goodbye", sender: { name: ERASED_ACCOUNT_NAME } },
    ]);
  });

  it("caps the messages of one conversation and names it in truncatedCollections", async () => {
    const caller = await createNamedUser("Caller Person");
    const otherPerson = await createNamedUser(OTHER_PERSON_NAME);
    const joinedAt = subMinutes(new Date(), 60);
    const conversation = await createConversationBetween(ConversationType.DIRECT, [
      { userId: caller.id, joinedAt },
      { userId: otherPerson.id },
    ]);
    await prisma.message.createMany({
      data: Array.from({ length: DATA_EXPORT_MESSAGES_PER_CONVERSATION_LIMIT + 1 }, (_, index) => ({
        conversationId: conversation.id,
        senderId: otherPerson.id,
        body: `Message ${index}`,
        createdAt: addMinutes(joinedAt, index),
      })),
    });

    const exported = await exportDataFor(caller.id);

    expect(exported.conversations[0].messages).toHaveLength(
      DATA_EXPORT_MESSAGES_PER_CONVERSATION_LIMIT,
    );
    expect(exported.truncatedCollections).toEqual([`conversationMessages:${conversation.id}`]);
  });
});
