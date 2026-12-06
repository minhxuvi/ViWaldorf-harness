import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUserFromCookies } from "@/lib/server/auth";
import {
  ALLOWED_PUBLISH_MIME_TYPES,
  AudioPublishAction,
  getDefaultVoiceLabel,
  isAudioPublishConfigured,
  isAudioPublisherEmail,
  isValidPublishSceneId,
  MAX_PUBLIC_AUDIO_BYTES,
  normalizeAudioMimeType,
  signAudioPublishToken,
} from "@/lib/server/audioPublishToken";
import { getAudioPublishApiBaseUrl } from "@/lib/storyAudio";
import { getStoryRegistryById } from "@/lib/storyRegistry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthenticatedUserFromCookies();
    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để thực hiện thao tác này." },
        { status: 401 }
      );
    }

    if (!isAudioPublisherEmail(user.email)) {
      return NextResponse.json(
        { error: "Tài khoản của bạn chưa được cấp quyền xuất bản audio công khai." },
        { status: 403 }
      );
    }

    if (!isAudioPublishConfigured()) {
      return NextResponse.json(
        { error: "Tính năng xuất bản audio chưa được cấu hình trên máy chủ." },
        { status: 503 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      action?: unknown;
      storyId?: unknown;
      lang?: unknown;
      sceneId?: unknown;
      voiceLabel?: unknown;
      durationSeconds?: unknown;
      sizeBytes?: unknown;
      mimeType?: unknown;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Dữ liệu yêu cầu không hợp lệ." }, { status: 400 });
    }

    const action = body.action;
    if (action !== "publish" && action !== "unpublish") {
      return NextResponse.json({ error: "Hành động xuất bản không hợp lệ." }, { status: 422 });
    }

    const storyId = typeof body.storyId === "string" ? body.storyId.trim() : "";
    const storyEntry = getStoryRegistryById(storyId);
    if (!storyEntry || !storyEntry.enabled) {
      return NextResponse.json({ error: "Không tìm thấy bộ truyện tương ứng." }, { status: 422 });
    }

    const lang = body.lang;
    if (lang !== "vi" && lang !== "en" && lang !== "zh") {
      return NextResponse.json({ error: "Ngôn ngữ không hợp lệ." }, { status: 422 });
    }

    const sceneId = typeof body.sceneId === "string" ? body.sceneId.trim() : "";
    if (!isValidPublishSceneId(sceneId)) {
      return NextResponse.json(
        { error: "Mã chương hoặc văn bản cổ không hợp lệ." },
        { status: 422 }
      );
    }

    let voiceLabel: string | undefined;
    let durationSeconds: number | undefined;

    if (action === "publish") {
      const rawVoiceLabel =
        typeof body.voiceLabel === "string" ? body.voiceLabel.trim() : "";
      const resolvedVoiceLabel = rawVoiceLabel || getDefaultVoiceLabel(user.name);
      if (!resolvedVoiceLabel || resolvedVoiceLabel.length > 80) {
        return NextResponse.json(
          { error: "Tên giọng kể hiển thị phải từ 1 đến 80 ký tự." },
          { status: 422 }
        );
      }
      voiceLabel = resolvedVoiceLabel;

      const rawDuration = Number(body.durationSeconds);
      if (!Number.isFinite(rawDuration) || rawDuration < 1 || rawDuration > 7200) {
        return NextResponse.json(
          { error: "Thời lượng bản thu phải từ 1 giây đến 2 giờ." },
          { status: 422 }
        );
      }
      durationSeconds = Math.round(rawDuration);

      const rawSize = Number(body.sizeBytes);
      if (!Number.isFinite(rawSize) || rawSize < 1 || rawSize > MAX_PUBLIC_AUDIO_BYTES) {
        return NextResponse.json(
          { error: "Dung lượng tệp audio vượt quá giới hạn 30 MB." },
          { status: 422 }
        );
      }

      const normalizedMime = normalizeAudioMimeType(
        typeof body.mimeType === "string" ? body.mimeType : ""
      );
      if (
        !ALLOWED_PUBLISH_MIME_TYPES.includes(
          normalizedMime as (typeof ALLOWED_PUBLISH_MIME_TYPES)[number]
        )
      ) {
        return NextResponse.json(
          { error: "Định dạng âm thanh chưa được hỗ trợ để xuất bản công khai." },
          { status: 422 }
        );
      }
    }

    const typedAction: AudioPublishAction = action;
    const { token, expiresAt } = signAudioPublishToken({
      action: typedAction,
      repo: storyEntry.audioSlug,
      lang,
      sceneId,
      voiceLabel,
      durationSeconds,
      publisherEmail: user.email,
    });

    const apiBase = getAudioPublishApiBaseUrl();
    const endpointUrl = `${apiBase}/${typedAction}`;

    return NextResponse.json({
      token,
      expiresAt,
      endpointUrl,
      repo: storyEntry.audioSlug,
      lang,
      sceneId,
    });
  } catch (err) {
    console.error("[api/audio/publish-token]", err);
    return NextResponse.json(
      { error: "Không thể khởi tạo phiên xuất bản audio." },
      { status: 500 }
    );
  }
}
