"use client";

import Modal from "@cloudscape-design/components/modal";
import IconButton from "@/components/icon-button";
import Box from "@cloudscape-design/components/box";
import React, { useState } from "react";

interface LogsProps {
  messages: unknown[];
}

const Logs: React.FC<LogsProps> = ({ messages }) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="absolute top-4 left-4 z-30 toolbar">
      <IconButton
        icon="file"
        label="Open logs"
        onClick={() => setIsOpen(true)}
      />
      <Modal
        visible={isOpen}
        onDismiss={() => setIsOpen(false)}
        header="Logs"
        closeAriaLabel="Close logs"
      >
        {!messages.length && (
          <Box color="text-body-secondary">No session events yet.</Box>
        )}
        {messages.map((message, index) => (
          <Box variant="pre" key={index}>
            {JSON.stringify(message, null, 2)}
          </Box>
        ))}
      </Modal>
    </div>
  );
};

export default Logs;
