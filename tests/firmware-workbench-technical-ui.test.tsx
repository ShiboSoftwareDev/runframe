import { expect, test } from "bun:test"
import { renderToStaticMarkup } from "react-dom/server"
import {
  FirmwareDeviceTree,
  FirmwareSimulationViewer,
} from "../lib/components/FirmwareSimulationViewer/FirmwareSimulationViewer"
import type { FirmwareSimulationState } from "../lib/components/FirmwareSimulationViewer/firmware-simulation-api"

const enumeratedState: FirmwareSimulationState = {
  is_configured: true,
  is_running: false,
  is_building: false,
  is_programming: false,
  is_in_bootloader: true,
  has_error: false,
  has_hardware_fault: false,
  has_power_fault: false,
  display_status: "bootloader",
  mcu_component_name: "U1",
  usb: {
    connector_component_name: "USB1",
    is_connected: true,
    is_powered: true,
    is_enumerated: true,
    has_hardware_fault: false,
    has_overcurrent_fault: false,
    display_status: "powered",
  },
  hardware_check: {
    is_complete: true,
    has_errors: false,
    display_status: "passed",
    issues: [],
    shorts: [],
  },
  reset_control: {
    component_name: "SW_RESET",
    bootloader_entry_method: "double_press",
    max_interval_ms: 1_000,
    presses_registered: 0,
  },
  buttons: [{ component_name: "SW1", is_pressed: false }],
  direct_switches: [
    {
      component_name: "SW_DIRECT_1",
      led_component_name: "LED_DIRECT_1",
      actuation: "momentary",
      is_closed: false,
    },
  ],
  leds: [{ component_name: "LED1", is_on: false }],
}

const renderDeviceTree = (firmwareSimulation: FirmwareSimulationState) =>
  renderToStaticMarkup(
    <FirmwareDeviceTree
      firmwareSimulation={firmwareSimulation}
      firmwareSource={null}
      sourceCode=""
      isSourceDirty={false}
      isUpdating={false}
      onSourceCodeChange={() => undefined}
      onButtonChange={() => undefined}
      onDirectSwitchChange={() => undefined}
      onUsbToggle={() => undefined}
      onReset={() => undefined}
      onProgram={() => undefined}
      onSave={() => undefined}
      onBuild={() => undefined}
    />,
  )

test("starts as a physical I/O list without programming controls", () => {
  const shellMarkup = renderToStaticMarkup(
    <FirmwareSimulationViewer circuitJson={[]} apiBaseUrl="/api" />,
  )
  const markup = renderDeviceTree({
    ...enumeratedState,
    is_in_bootloader: false,
    display_status: "stopped",
    usb: {
      ...enumeratedState.usb,
      is_connected: false,
      is_powered: false,
      is_enumerated: false,
      display_status: "disconnected",
    },
  })

  expect(shellMarkup).toContain("I/O")
  expect(markup).toContain("SW1")
  expect(markup).toContain("SW_DIRECT_1")
  expect(markup).toContain("CONTACT=OPEN")
  expect(markup).toContain("LOAD=LED_DIRECT_1")
  expect(markup).toContain("LED1")
  expect(markup).toContain("SW_RESET")
  expect(markup).toContain("USB1")
  expect(markup).toContain("CABLE=DISCONNECTED")
  expect(markup).toContain("CONNECT")
  expect(markup).not.toContain("PROGRAM")
  expect(markup).not.toContain("Step")
})

test("nests the enumerated chip and programmer under connected USB", () => {
  const markup = renderDeviceTree(enumeratedState)

  expect(markup).toContain("SW1")
  expect(markup).toContain("LED1")
  expect(markup).toContain("USB1")
  expect(markup).toContain("U1")
  expect(markup).toContain("MODE=SAM-BA")
  expect(markup).toContain("PROGRAM")
  expect(markup.indexOf("USB1")).toBeLessThan(markup.indexOf("U1"))
  expect(markup.indexOf("U1")).toBeLessThan(markup.indexOf("PROGRAM"))

  const programLabelIndex = markup.indexOf("PROGRAM")
  const programButtonStart = markup.lastIndexOf("<button", programLabelIndex)
  const programButtonTag = markup.slice(
    programButtonStart,
    markup.indexOf(">", programButtonStart),
  )
  expect(programButtonTag).not.toMatch(/\sdisabled(?:=|>)/)
})

test("does not invent a chip when USB has no enumerated device", () => {
  const markup = renderDeviceTree({
    ...enumeratedState,
    is_in_bootloader: false,
    display_status: "hardware_fault",
    usb: {
      ...enumeratedState.usb,
      is_enumerated: false,
      has_hardware_fault: true,
      display_status: "hardware_fault",
    },
  })

  expect(markup).toContain("NO_USB_DEVICE")
  expect(markup).not.toContain("MODE=SAM-BA")
  expect(markup).not.toContain(">PROGRAM<")
})
