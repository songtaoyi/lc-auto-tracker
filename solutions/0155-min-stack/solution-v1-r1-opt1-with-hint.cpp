class MinStack {
public:
    MinStack() {}

    void push(int value) {
        s.emplace(value);
        if (minStack.empty() || value <= minStack.top())
            minStack.emplace(value);
    }

    void pop() {
        if (minStack.top() == s.top()) {
            minStack.pop();
        }
        s.pop();
    }

    int top() { return s.top(); }

    int getMin() { return minStack.top(); }

private:
    stack<int> s;
    stack<int> minStack;
};

/**
 * Your MinStack object will be instantiated and called as such:
 * MinStack* obj = new MinStack();
 * obj->push(value);
 * obj->pop();
 * int param_3 = obj->top();
 * int param_4 = obj->getMin();
 */