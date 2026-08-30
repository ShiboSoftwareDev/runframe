import { expect, test } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"
import { FirmwareSimulationViewer } from "../lib/components/FirmwareSimulationViewer/FirmwareSimulationViewer"

test("renders an ungated technical firmware bench", () => {
  const markup = renderToStaticMarkup(
    <FirmwareSimulationViewer circuitJson={[]} apiBaseUrl="/api" />,
  )

  expect(markup).toContain("Firmware Bench")
  expect(markup).toContain("USB HOST")
  expect(markup).toContain("Run Programmer")
  expect(markup).not.toContain("Step")
  expect(markup).not.toContain("Plug in the board")
  const programLabelIndex = markup.indexOf("Run Programmer")
  const programButtonStart = markup.lastIndexOf("<button", programLabelIndex)
  const programButtonTag = markup.slice(
    programButtonStart,
    markup.indexOf(">", programButtonStart),
  )
  expect(programButtonTag).not.toMatch(/\sdisabled(?:=|>)/)
})
