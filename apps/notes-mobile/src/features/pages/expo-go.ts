import Constants, { ExecutionEnvironment } from "expo-constants";

/** True in the Expo Go app, which has no native rich editor. */
export const inExpoGo =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
