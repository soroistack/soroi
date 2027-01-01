import { createContext, useContext } from "react";

export interface ListState {
  list: string;
  cursor: string | null;
  picked: ReadonlySet<string>;
}

export const EMPTY_LIST: ListState = {
  list: "",
  cursor: null,
  picked: new Set(),
};

export const ListStateContext = createContext<{
  state: ListState;
  setState: (state: ListState) => void;
}>({ state: EMPTY_LIST, setState: () => {} });

export function useListState(list: string) {
  const { state, setState } = useContext(ListStateContext);
  const own = state.list === list ? state : { ...EMPTY_LIST, list };
  return {
    cursor: own.cursor,
    picked: own.picked,
    setCursor: (cursor: string | null) => setState({ ...own, cursor }),
    setPicked: (picked: ReadonlySet<string>, cursor = own.cursor) =>
      setState({ ...own, picked, cursor }),
  };
}
