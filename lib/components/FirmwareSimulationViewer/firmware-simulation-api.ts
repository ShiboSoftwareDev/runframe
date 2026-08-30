import type { CircuitJson } from "circuit-json"

export interface FirmwareProgrammingReceipt {
  method: "usb_sam_ba"
  bytes_written: number
  sha256: string
  is_verified: boolean
}

export interface FirmwareButtonState {
  component_name: string
  is_pressed: boolean
}

export interface FirmwareDirectSwitchState {
  component_name: string
  led_component_name: string
  actuation: "momentary" | "latching"
  is_closed: boolean
}

export interface FirmwareLedState {
  component_name: string
  is_on: boolean
}

export interface FirmwareSimulationState {
  is_configured: boolean
  is_running: boolean
  is_building: boolean
  is_programming: boolean
  is_in_bootloader: boolean
  has_error: boolean
  has_hardware_fault: boolean
  has_power_fault: boolean
  display_status:
    | "not_configured"
    | "stopped"
    | "building"
    | "programming"
    | "bootloader"
    | "ready"
    | "power_fault"
    | "hardware_fault"
    | "error"
  usb: {
    connector_component_name?: string
    is_connected: boolean
    is_powered: boolean
    is_enumerated: boolean
    has_hardware_fault: boolean
    has_overcurrent_fault: boolean
    display_status:
      | "disconnected"
      | "powered"
      | "hardware_fault"
      | "overcurrent_fault"
  }
  hardware_check: {
    is_complete: boolean
    has_errors: boolean
    display_status: "unchecked" | "passed" | "failed"
    issues: string[]
    shorts: Array<{
      layer: string
      x_mm: number
      y_mm: number
      first_owner_labels: string[]
      second_owner_labels: string[]
      pixel_count: number
    }>
  }
  reset_control?: {
    component_name: string
    bootloader_entry_method: "double_press"
    max_interval_ms: number
    presses_registered: 0 | 1
  }
  firmware_project?: {
    source_file_path: string
    artifact_file_path: string
    language: string
    is_building: boolean
    has_build_errors: boolean
    display_status: "not_built" | "building" | "succeeded" | "failed"
    build_output?: string
    has_build_artifact: boolean
    is_build_current: boolean
  }
  firmware_file_path?: string
  mcu_component_name?: string
  programming?: FirmwareProgrammingReceipt
  buttons: FirmwareButtonState[]
  direct_switches?: FirmwareDirectSwitchState[]
  leds: FirmwareLedState[]
  error_message?: string
}

export interface FirmwareSource {
  file_path: string
  language: string
  content: string
}

interface FirmwareSimulationResponse {
  firmware_simulation: FirmwareSimulationState
}

interface ErrorResponse {
  error?: {
    error_code?: string
    message?: string
  }
}

interface FirmwareSourceResponse {
  firmware_source: FirmwareSource
}

type FirmwareResource =
  | "firmware_simulation"
  | "firmware_source"
  | "firmware_build"
  | "firmware_usb"
  | "firmware_reset"
type FirmwareVerb = "get" | "create" | "update" | "delete"

const getEndpoint = (request: {
  apiBaseUrl: string
  resource: FirmwareResource
  verb: FirmwareVerb
}): string =>
  `${request.apiBaseUrl.replace(/\/$/, "")}/${request.resource}/${request.verb}`

const parseResponse = async (
  response: Response,
): Promise<FirmwareSimulationState> => {
  const responseBody = (await response.json()) as
    | FirmwareSimulationResponse
    | ErrorResponse
  if (!response.ok || !("firmware_simulation" in responseBody)) {
    throw new Error(
      "error" in responseBody
        ? (responseBody.error?.message ?? "Firmware simulation request failed")
        : "Firmware simulation request failed",
    )
  }
  return responseBody.firmware_simulation
}

export const getFirmwareSimulation = async (request: {
  apiBaseUrl: string
  circuitJson: CircuitJson
}): Promise<FirmwareSimulationState> =>
  postFirmwareResource({
    apiBaseUrl: request.apiBaseUrl,
    resource: "firmware_simulation",
    verb: "get",
    requestBody: { circuit_json: request.circuitJson },
  })

export const getFirmwareSource = async (
  apiBaseUrl: string,
): Promise<FirmwareSource> => {
  const response = await fetch(
    getEndpoint({ apiBaseUrl, resource: "firmware_source", verb: "get" }),
    { cache: "no-store" },
  )
  const responseBody = (await response.json()) as
    | FirmwareSourceResponse
    | ErrorResponse
  if (!response.ok || !("firmware_source" in responseBody)) {
    throw new Error(
      "error" in responseBody
        ? (responseBody.error?.message ?? "Unable to load firmware source")
        : "Unable to load firmware source",
    )
  }
  return responseBody.firmware_source
}

const postFirmwareResource = async (request: {
  apiBaseUrl: string
  resource: FirmwareResource
  verb: FirmwareVerb
  requestBody?: object
}): Promise<FirmwareSimulationState> =>
  parseResponse(
    await fetch(
      getEndpoint({
        apiBaseUrl: request.apiBaseUrl,
        resource: request.resource,
        verb: request.verb,
      }),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request.requestBody ?? {}),
      },
    ),
  )

export const saveFirmwareSource = async (request: {
  apiBaseUrl: string
  sourceCode: string
}): Promise<FirmwareSimulationState> =>
  postFirmwareResource({
    apiBaseUrl: request.apiBaseUrl,
    resource: "firmware_source",
    verb: "update",
    requestBody: { source_code: request.sourceCode },
  })

export const buildFirmware = async (
  apiBaseUrl: string,
): Promise<FirmwareSimulationState> =>
  postFirmwareResource({
    apiBaseUrl,
    resource: "firmware_build",
    verb: "create",
  })

export const connectFirmwareUsb = async (request: {
  apiBaseUrl: string
  circuitJson: CircuitJson
}): Promise<FirmwareSimulationState> =>
  postFirmwareResource({
    apiBaseUrl: request.apiBaseUrl,
    resource: "firmware_usb",
    verb: "update",
    requestBody: {
      is_connected: true,
      circuit_json: request.circuitJson,
    },
  })

export const disconnectFirmwareUsb = async (
  apiBaseUrl: string,
): Promise<FirmwareSimulationState> =>
  postFirmwareResource({
    apiBaseUrl,
    resource: "firmware_usb",
    verb: "update",
    requestBody: { is_connected: false },
  })

export const pressFirmwareReset = async (request: {
  apiBaseUrl: string
  circuitJson: CircuitJson
}): Promise<FirmwareSimulationState> =>
  postFirmwareResource({
    apiBaseUrl: request.apiBaseUrl,
    resource: "firmware_reset",
    verb: "create",
    requestBody: { circuit_json: request.circuitJson },
  })

export const createFirmwareSimulation = async (request: {
  apiBaseUrl: string
  circuitJson: CircuitJson
}): Promise<FirmwareSimulationState> =>
  postFirmwareResource({
    apiBaseUrl: request.apiBaseUrl,
    resource: "firmware_simulation",
    verb: "create",
    requestBody: { circuit_json: request.circuitJson },
  })

export const updateFirmwareSimulation = async (request: {
  apiBaseUrl: string
  buttonComponentName?: string
  isPressed?: boolean
  switchComponentName?: string
  isClosed?: boolean
}): Promise<FirmwareSimulationState> =>
  postFirmwareResource({
    apiBaseUrl: request.apiBaseUrl,
    resource: "firmware_simulation",
    verb: "update",
    requestBody: {
      ...(request.buttonComponentName === undefined
        ? {}
        : { button_component_name: request.buttonComponentName }),
      ...(request.isPressed === undefined
        ? {}
        : { is_pressed: request.isPressed }),
      ...(request.switchComponentName === undefined
        ? {}
        : { switch_component_name: request.switchComponentName }),
      ...(request.isClosed === undefined
        ? {}
        : { is_closed: request.isClosed }),
    },
  })
