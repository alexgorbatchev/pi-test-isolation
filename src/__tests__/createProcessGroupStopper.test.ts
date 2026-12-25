import { expect, mock, test } from "bun:test";
import { createProcessGroupStopper } from "../createProcessGroupStopper";
import type { IGroupSystem } from "../types";
import { deniedSignal, groupSystem, missingGroup } from "./helpers";

test("an absent group needs no cleanup wait", async () => {
  const signal = mock<IGroupSystem["signal"]>(missingGroup);
  await createProcessGroupStopper(42, 100, groupSystem(signal))();
  expect(signal.mock.calls).toEqual([[42, "SIGTERM"]]);
});

test("graceful shutdown stops without a forced signal", async () => {
  const signal = mock<IGroupSystem["signal"]>(() => {})
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(missingGroup);
  await createProcessGroupStopper(42, 100, groupSystem(signal))();
  expect(signal.mock.calls).toEqual([
    [42, "SIGTERM"],
    [42, 0],
  ]);
});

test("shutdown escalates and verifies disappearance after the forced signal", async () => {
  const signal = mock<IGroupSystem["signal"]>(() => {})
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(missingGroup);
  await createProcessGroupStopper(42, 100, groupSystem(signal))();
  expect(signal.mock.calls).toEqual([
    [42, "SIGTERM"],
    [42, 0],
    [42, 0],
    [42, 0],
    [42, "SIGKILL"],
    [42, 0],
  ]);
});

test("cancellation and final cleanup share the same failed shutdown", async () => {
  const signal = mock<IGroupSystem["signal"]>(() => {});
  const stop = createProcessGroupStopper(42, 100, groupSystem(signal));
  const cancellation = stop();
  const cleanup = stop();
  expect(cleanup).toBe(cancellation);
  await expect(cleanup).rejects.toThrow("Process group 42 did not exit after SIGKILL");
  expect(signal.mock.calls).toEqual([
    [42, "SIGTERM"],
    [42, 0],
    [42, 0],
    [42, 0],
    [42, "SIGKILL"],
    [42, 0],
    [42, 0],
    [42, 0],
  ]);
});

test("unexpected termination errors are not mistaken for absence", async () => {
  const signal = mock<IGroupSystem["signal"]>(deniedSignal);
  await expect(createProcessGroupStopper(42, 100, groupSystem(signal))()).rejects.toMatchObject({ code: "EPERM" });
});

test("cleanup retries transient permission errors until the group reports absence", async () => {
  const signal = mock<IGroupSystem["signal"]>(missingGroup)
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(deniedSignal);
  await createProcessGroupStopper(42, 100, groupSystem(signal))();
  expect(signal.mock.calls).toEqual([
    [42, "SIGTERM"],
    [42, 0],
    [42, 0],
  ]);
});

test("unexpected probe errors are not mistaken for absence", async () => {
  const signal = mock<IGroupSystem["signal"]>(() => {})
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(deniedSignal)
    .mockImplementationOnce(deniedSignal);
  await expect(createProcessGroupStopper(42, 100, groupSystem(signal))()).rejects.toMatchObject({ code: "EPERM" });
});

test("a group that disappears while escalating is finished", async () => {
  const signal = mock<IGroupSystem["signal"]>(() => {})
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(() => {})
    .mockImplementationOnce(missingGroup);
  await createProcessGroupStopper(42, 100, groupSystem(signal))();
  expect(signal.mock.calls).toEqual([
    [42, "SIGTERM"],
    [42, 0],
    [42, 0],
    [42, 0],
    [42, "SIGKILL"],
  ]);
});
