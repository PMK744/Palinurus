import { Namespace, OperationCode, ScriptKind } from "../enums";

/**
 * An operation sent from the host renderer to the page runtime.
 * Node identifiers are numbers, the root container is always `0`.
 */
type Operation =
  | [code: OperationCode.Clear]
  | [code: OperationCode.Create, id: number, tag: string, namespace: Namespace]
  | [code: OperationCode.CreateText, id: number, text: string]
  | [code: OperationCode.Append, parent: number, child: number]
  | [code: OperationCode.Insert, parent: number, child: number, before: number]
  | [code: OperationCode.Remove, parent: number, child: number]
  | [code: OperationCode.SetAttribute, id: number, name: string, value: string]
  | [code: OperationCode.RemoveAttribute, id: number, name: string]
  | [code: OperationCode.SetProperty, id: number, name: string, value: unknown]
  | [code: OperationCode.SetStyle, id: number, name: string, value: string]
  | [code: OperationCode.SetText, id: number, text: string]
  | [code: OperationCode.Listen, id: number, type: string]
  | [code: OperationCode.Unlisten, id: number, type: string]
  | [code: OperationCode.Call, id: number, method: string, args: Array<unknown>]
  | [
      code: OperationCode.DefineScript,
      script: string,
      kind: ScriptKind,
      code: string
    ]
  | [
      code: OperationCode.AttachScript,
      id: number,
      key: string,
      script: string,
      props: unknown
    ]
  | [code: OperationCode.UpdateScript, id: number, key: string, props: unknown]
  | [code: OperationCode.DetachScript, id: number, key: string];

export { Operation };
