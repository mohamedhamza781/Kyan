import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Box, Paper, Stack, Tab, Tabs } from "@mui/material";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import Visits from "./Visits";
import Conversations from "./Conversations";

/**
 * Unified page combining Visits and Conversations under a single sidebar tab
 * with sub-tabs so existing /visits and /conversations URLs stay intact.
 */
export default function VisitsAndConversations() {
  const location = useLocation();
  const navigate = useNavigate();
  const { establishmentId } = useParams();

  const isConversations = location.pathname.endsWith("/conversations");
  const activeTab = isConversations ? "conversations" : "visits";

  function handleTabChange(_, nextTab) {
    navigate(`/admin/${establishmentId}/${nextTab}`);
  }

  return (
    <Stack spacing={2.5}>
      <Paper
        elevation={0}
        sx={{
          px: 1.5,
          pt: 0.75,
          borderRadius: "14px",
          border: "1px solid #E2E8F0",
          backgroundColor: "#FFFFFF",
          boxShadow: "0 1px 3px rgba(15, 23, 42, 0.04)",
        }}
      >
        <Tabs
          value={activeTab}
          onChange={handleTabChange}
          textColor="primary"
          indicatorColor="primary"
          sx={{
            minHeight: 44,
            "& .MuiTab-root": {
              minHeight: 44,
              fontFamily: '"Cairo"',
              fontWeight: 700,
              fontSize: "0.88rem",
              textTransform: "none",
              gap: 1,
            },
          }}
        >
          <Tab
            value="visits"
            label="الزيارات"
            icon={<HistoryRoundedIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
          />
          <Tab
            value="conversations"
            label="المحادثات"
            icon={<ChatBubbleOutlineRoundedIcon sx={{ fontSize: 18 }} />}
            iconPosition="start"
          />
        </Tabs>
      </Paper>

      <Box>{activeTab === "visits" ? <Visits /> : <Conversations />}</Box>
    </Stack>
  );
}
