import React, { useRef, useState } from 'react';
import { Button, DatePicker, Form, Input, message } from 'antd';
import api from '../services/api';

export default function FollowupCard({ contact, onSaved }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function save(values) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await api.post(`/api/contacts/${contact.id}/followups`, {
        summary: values.summary.trim(), nextStep: values.nextStep.trim(),
        startTime: values.when?.second(0).format('YYYY-MM-DD HH:mm:ss'),
      });
      setOpen(false);
      onSaved();
      message.success('联系记录已保存');
    } catch (err) {
      message.error(err.response?.data?.message || '未能保存记录');
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  return <section className="bg-white rounded-xl p-3 mb-3">
    {open ? <Form layout="vertical" onFinish={save}>
      <Form.Item name="summary" label="聊天内容" rules={[{ required: true, whitespace: true }]}><Input.TextArea maxLength={2000} /></Form.Item>
      <Form.Item name="nextStep" label="下一步" rules={[{ required: true, whitespace: true }]}><Input maxLength={150} /></Form.Item>
      <Form.Item name="when" label="安排下次联系（可选）"><DatePicker showTime format="YYYY-MM-DD HH:mm" /></Form.Item>
      <Button type="primary" htmlType="submit" loading={busy}>保存记录</Button>
      <Button type="text" disabled={busy} onClick={() => setOpen(false)}>取消</Button>
    </Form> : <Button onClick={() => setOpen(true)}>添加联系记录</Button>}
  </section>;
}
