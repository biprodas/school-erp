import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { memo, useEffect } from "react"
import type { UseFormRegister } from "react-hook-form"
import { describe, expect, it, vi } from "vitest"
import { z } from "zod/mini"

import { renderApp } from "~/test/api"

import { useMutationForm } from "./use-mutation-form"

type Values = { days: string }

/** Registers only when `register` changes, as compiled screens do. */
const Days = memo(function Days({
  register,
}: {
  register: UseFormRegister<Values>
}) {
  return <input aria-label="days" {...register("days")} />
})

function Screen({ submit }: { submit: (values: Values) => Promise<unknown> }) {
  const form = useMutationForm({
    schema: z.object({ days: z.string() }),
    defaultValues: { days: "7" },
    submit,
  })
  const { discard } = form
  useEffect(() => {
    discard({ days: "7" })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <form onSubmit={form.onSubmit}>
      <Days register={form.form.register} />
      <output>{String(form.isDirty)}</output>
      <button aria-label="save" />
      <button type="button" aria-label="discard" onClick={() => discard()} />
    </form>
  )
}

describe("useMutationForm", () => {
  it("keeps memoized inputs connected after a reset and after a save", async () => {
    const submit = vi.fn((values: Values) => Promise.resolve(values))
    renderApp(<Screen submit={submit} />)
    const user = userEvent.setup()
    const input = screen.getByLabelText<HTMLInputElement>("days")
    const type = async (text: string) => {
      await user.clear(input)
      await user.type(input, text)
    }

    await type("3")
    expect(screen.getByRole("status").textContent).toBe("true")
    await user.click(screen.getByRole("button", { name: "discard" }))
    expect(input.value).toBe("7")

    for (const [i, days] of ["4", "5"].entries()) {
      await type(days)
      await user.click(screen.getByRole("button", { name: "save" }))
      await waitFor(() => expect(submit).toHaveBeenCalledTimes(i + 1))
      expect(submit.mock.calls[i][0]).toEqual({ days })
    }
  })
})
