// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import * as webpush from "web-push";
import { sendWebPushToOwner } from "./pushService";

vi.mock("web-push", () => ({
  setVapidDetails: vi.fn(),
  generateVAPIDKeys: vi.fn(() => ({ publicKey: "pub", privateKey: "priv" })),
  sendNotification: vi.fn(async () => ({ statusCode: 201 })),
}));

describe("pushService rich web push payload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("serializes icon, image banner, action buttons (max 2) and actionUrls for push-sw.js", async () => {
    const fakeDb: any = {
      get: vi.fn(async () => ({
        value: JSON.stringify({
          publicKey: "test-pub",
          privateKey: "test-priv",
          subject: "mailto:test@hr-rr.ru",
        }),
      })),
      all: vi.fn(async () => [
        {
          id: "sub_1",
          endpoint: "https://push.example/sub/1",
          p256dh: "key_p256",
          auth: "key_auth",
        },
      ]),
      run: vi.fn(async () => ({})),
    };

    const res = await sendWebPushToOwner(fakeDb, {
      ownerType: "employer",
      ownerIds: ["emp_1"],
      title: "Итог интервью: Иван Иванов",
      body: "Рекомендован • 92/100",
      url: "https://hr-rr.ru/emp1/crm?candidate=10",
      icon: "https://hr-rr.ru/icons/pwa/pwa-192x192.png",
      image: "https://hr-rr.ru/files/avatar_10.jpg",
      actions: [
        { action: "open_crm", title: "Открыть в CRM", url: "https://hr-rr.ru/emp1/crm?candidate=10" },
        { action: "open_vacancy", title: "Вакансия", url: "https://hr-rr.ru/comrentrop/vac1" },
        { action: "extra_ignored", title: "Лишняя кнопка", url: "https://hr-rr.ru" },
      ],
    });

    expect(res).toEqual({ sent: 1, failed: 0, removed: 0 });
    expect(webpush.sendNotification).toHaveBeenCalledTimes(1);

    const sentPayloadRaw = (webpush.sendNotification as any).mock.calls[0][1] as string;
    const sentPayload = JSON.parse(sentPayloadRaw);

    expect(sentPayload.title).toBe("Итог интервью: Иван Иванов");
    expect(sentPayload.image).toBe("https://hr-rr.ru/files/avatar_10.jpg");
    expect(sentPayload.actions).toHaveLength(2);
    expect(sentPayload.actions[0]).toEqual({ action: "open_crm", title: "Открыть в CRM" });
    expect(sentPayload.data.actionUrls).toEqual({
      open_crm: "https://hr-rr.ru/emp1/crm?candidate=10",
      open_vacancy: "https://hr-rr.ru/comrentrop/vac1",
    });
  });
});

import {
  isVacancyChannelEnabledForEvent,
  parseNotificationsConfig,
  parseVacancyNotificationsConfig,
} from "./pushService";
import { collectTelegramTargetsFromConfig } from "../telegram";
import { normalizeVacancyNotificationsConfig } from "../../../src/pwa/notificationConfig";

describe("vacancy notification inheritance & multi-target Telegram parity", () => {
  it("inherits profile Bell/Push/Telegram matrix when custom_enabled is false", () => {
    const profile = parseNotificationsConfig(
      {
        channels: { bell: true, telegram: true, push: false },
        event_channels: {
          new_candidate: { bell: true, telegram: false, push: true },
          certificate_ready: { bell: true, telegram: true, push: false },
        },
      },
      "employer"
    );

    const serverVac = parseVacancyNotificationsConfig(
      {
        custom_enabled: false,
        events: { new_candidate: true }, // ignored because custom_enabled=false
      },
      profile
    );
    expect(serverVac.custom_enabled).toBe(false);
    expect(isVacancyChannelEnabledForEvent(serverVac, "new_candidate", "telegram")).toBe(false);
    expect(isVacancyChannelEnabledForEvent(serverVac, "new_candidate", "bell")).toBe(true);
    expect(isVacancyChannelEnabledForEvent(serverVac, "new_candidate", "push")).toBe(false);

    const clientVac = normalizeVacancyNotificationsConfig({ custom_enabled: false }, profile as any);
    expect(clientVac.event_channels.new_candidate.telegram).toBe(false);
    expect(clientVac.channels.push).toBe(false);
  });

  it("applies independent vacancy Bell/Push/Telegram overrides when custom_enabled is true", () => {
    const profile = parseNotificationsConfig({}, "employer");
    const vac = parseVacancyNotificationsConfig(
      {
        custom_enabled: true,
        telegram_group_ids: "-1004326240361",
        channels: { bell: true, telegram: true, push: true },
        event_channels: {
          new_candidate: { bell: false, telegram: true, push: false },
          interview_reject: { bell: true, telegram: false, push: true },
        },
      },
      profile
    );

    expect(isVacancyChannelEnabledForEvent(vac, "new_candidate", "bell")).toBe(false);
    expect(isVacancyChannelEnabledForEvent(vac, "new_candidate", "push")).toBe(false);
    expect(isVacancyChannelEnabledForEvent(vac, "new_candidate", "telegram")).toBe(true);
    expect(isVacancyChannelEnabledForEvent(vac, "interview_reject", "telegram")).toBe(false);
    expect(isVacancyChannelEnabledForEvent(vac, "interview_reject", "bell")).toBe(true);
  });

  it("collects personal, group, and channel Telegram targets simultaneously and deduplicates t.me/@handle", () => {
    const targets = collectTelegramTargetsFromConfig(
      {
        telegram_user_ids: "169262990, 5816412967",
        telegram_group_ids: "-1004326240361",
        telegram_channel_ids: "@RoboRecrutChannel, https://t.me/RoboRecrutChannel, -100999888777",
      },
      "169262990"
    );

    expect(targets).toEqual([
      "169262990",
      "5816412967",
      "-1004326240361",
      "@RoboRecrutChannel",
      "-100999888777",
    ]);
  });
});

