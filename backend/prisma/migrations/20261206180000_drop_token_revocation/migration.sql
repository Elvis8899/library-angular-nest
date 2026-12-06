-- The drop of expand, switch, drop: no API reads or writes TokenRevocation
-- since access tokens are held to the user's accessVersion (kit-server
-- 0.4.0's sessions)
DROP TABLE "TokenRevocation";
