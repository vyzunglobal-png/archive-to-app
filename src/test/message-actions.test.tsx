import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MessageActionTrigger } from "@/components/vyzun/MessageActionTrigger";
import { chatMessageShareText, chatMessageText } from "@/lib/chat-attachments";

afterEach(() => { cleanup(); vi.useRealTimers(); });
describe("message actions", () => {
  it("opens the same actions on tap or context menu", () => {
    const actions = vi.fn();
    render(<MessageActionTrigger onActions={actions}>Hi, Hello</MessageActionTrigger>);
    fireEvent.click(screen.getByRole("button"));
    fireEvent.contextMenu(screen.getByRole("button"));
    expect(actions).toHaveBeenCalledTimes(2);
  });
  it("opens once after a 500ms hold, without repeating on touch release", () => {
    vi.useFakeTimers();
    const actions = vi.fn();
    render(<MessageActionTrigger onActions={actions}>Reel</MessageActionTrigger>);
    const trigger = screen.getByRole("button");
    fireEvent.touchStart(trigger);
    vi.advanceTimersByTime(499);
    expect(actions).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(actions).toHaveBeenCalledTimes(1);
    fireEvent.touchEnd(trigger);
    fireEvent.click(trigger);
    expect(actions).toHaveBeenCalledTimes(1);
  });
  it("does not open a menu while scrolling", () => {
    vi.useFakeTimers();
    const actions = vi.fn();
    render(<MessageActionTrigger onActions={actions}>Reel</MessageActionTrigger>);
    fireEvent.touchStart(screen.getByRole("button"));
    fireEvent.touchMove(screen.getByRole("button"));
    vi.advanceTimersByTime(600);
    expect(actions).not.toHaveBeenCalled();
  });
  it("shares the Reel destination, never its expiring private video link", () => {
    const message = { body: null, attachment: { type: "reel", reel_id: "11111111-1111-1111-1111-111111111111", creator_username: "rhea", caption: "Campus", video_url: "https://private.example/video?token=secret" } };
    expect(chatMessageShareText(message, "https://vyzun.example")).toBe("Reel by @rhea · Campus\nhttps://vyzun.example/reels?reel=11111111-1111-1111-1111-111111111111");
    expect(chatMessageText(message)).toBe("Reel by @rhea · Campus");
  });
});