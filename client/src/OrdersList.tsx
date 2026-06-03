import React from 'react';
import type { Order, GarmentStatusFilter } from './App';

interface Props {
  orders: Order[];
  selectedStatus?: GarmentStatusFilter;
}

const statusLabel: Record<string, string> = {
  received: 'Received',
  in_cleaning: 'In Cleaning',
  ready: 'Ready for Pickup',
  delivered: 'Delivered',
};

export const OrdersList: React.FC<Props> = ({ orders, selectedStatus = 'all' }) => {
  if (orders.length === 0) {
    return <p>No active orders.</p>;
  }

  // Filter orders and garments based on selectedStatus
  const filteredOrders = orders
    .map((order) => ({
      ...order,
      garments: order.garments.filter(
        (g) => selectedStatus === 'all' || g.status === selectedStatus
      ),
    }))
    .filter((order) => order.garments.length > 0); // Remove orders with no matching garments

  if (filteredOrders.length === 0) {
    return <p>No garments found with status "{selectedStatus === 'all' ? 'any' : statusLabel[selectedStatus]}".</p>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {filteredOrders.map((order) => (
        <div
          key={order.id}
          style={{
            border: '1px solid #ccc',
            borderRadius: 4,
            padding: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <strong>{order.id}</strong>
            <span>{order.customerName}</span>
          </div>
          <small>Created: {new Date(order.createdAt).toLocaleString()}</small>
          <ul>
            {order.garments.map((g) => (
              <li key={g.id}>
                {g.description} - <em>{statusLabel[g.status] ?? g.status}</em>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
};
